#!/usr/bin/perl
use strict;
use warnings;
use Test::More;
use Fcntl qw(:flock);
use File::Path qw(make_path);
use File::Temp qw(tempdir);
use FindBin;
use lib "$FindBin::Bin/../../lib";
use Noosphere::RenderQueue;

my $revision = { version => 2, modified => '2026-12-27 06:00:00' };
my %jobs;
for my $id (1 .. 5) {
    $jobs{$id} = { %$revision, objectid => $id, eligible => 1 };
}
my $state = {};
my @delays;
for (1 .. 7) {
    my $retry = Noosphere::RenderQueue::record_failure($state, 1, $revision, 100, 3600);
    push @delays, $retry->{retry_at} - 100;
}
is_deeply(\@delays, [3600,7200,14400,28800,57600,86400,86400],
    'consecutive failures double their cooldown up to one day');

Noosphere::RenderQueue::record_failure($state, 3, $revision, 100, 3600);
Noosphere::RenderQueue::record_failure($state, 4, $revision, 100, 3600);
Noosphere::RenderQueue::record_failure($state, 9, $revision, 100, 3600);
$jobs{4}{version}++;
$jobs{5}{eligible} = 0;

sub ids { return [map { $_->{objectid} } @_] }
my @rows = @jobs{1,2,3,4,5,2};
is_deeply(ids(Noosphere::RenderQueue::select_jobs(\@rows, $state, 200)),
    [2,4], 'cooldown defers failures but allows edited and untried articles');
is_deeply(ids(Noosphere::RenderQueue::select_jobs(\@rows, $state, 3700)),
    [2,4,3], 'oldest untried articles stay ahead of an eligible retry');
is_deeply([sort keys %$state], [1,3], 'edited and absent entries lose their retry history');
my $reset = Noosphere::RenderQueue::record_failure($state, 4, $jobs{4}, 4000, 3600);
is($reset->{failures}, 1, 'a failed new revision starts a fresh cooldown');

my $root = tempdir(CLEANUP => 1);
my $statefile = "$root/bin/run/renderall-retries.json";
is_deeply(Noosphere::RenderQueue::load_state($statefile), {}, 'no existing state starts empty');
make_path("$root/bin/run");
Noosphere::RenderQueue::save_state($statefile, $state);
is_deeply(Noosphere::RenderQueue::load_state($statefile), $state, 'state survives a cron process boundary');
Noosphere::RenderQueue::save_state($statefile, {});
is_deeply(Noosphere::RenderQueue::load_state($statefile), {}, 'atomic replacement records a cleared retry history');

subtest 'worker across cron invocations' => sub {
    plan skip_all => 'optional DBD::SQLite required for worker integration'
        unless eval { require DBI; require DBD::SQLite; 1 };
    my $script = "$FindBin::Bin/../renderall";
    my $dsn = "dbi:SQLite:dbname=$root/queue.sqlite";
    my $db = DBI->connect($dsn, '', '', { RaiseError => 1 });
    $db->do('CREATE TABLE objects (uid INTEGER PRIMARY KEY, title TEXT, version INT, modified TEXT, outcome TEXT)');
    $db->do('CREATE TABLE cache (objectid INT, tbl TEXT, method TEXT, valid INT, build INT, touched TEXT)');
    $db->do("INSERT INTO objects VALUES (1,'Fails',1,'2020-01-01','failed'),(2,'Next',1,'2020-01-01','ready'),(3,'Busy',1,'2020-01-01','capacity')");
    $db->do("INSERT INTO cache VALUES (1,'objects','make4ht',0,0,'2020-01-01'),(2,'objects','make4ht',0,1,'2020-01-02'),(3,'objects','make4ht',0,0,'2020-01-03')");
    $db->disconnect();
    local $ENV{RENDERALL_ALLOW_ANY_USER} = 1;
    local $ENV{RENDERALL_MAX_TOTAL} = 1;
    local $ENV{RENDERALL_MAX_PER_METHOD} = 1;
    local $ENV{RENDERALL_FAILURE_COOLDOWN_SECONDS} = 3600;
    local $ENV{RENDERALL_METHODS} = 'make4ht';
    my $run = sub {
        my $pid = fork();
        die "fork: $!" unless defined $pid;
        if (!$pid) {
            local $FindBin::Bin = "$root/bin";
            local @ARGV;
            local $Noosphere::test_dsn = $dsn;
            local $Noosphere::test_root = $root;
            open STDOUT, '>', "$root/cron.log" or die $!;
            $INC{$_} = __FILE__ for qw(Noosphere.pm Noosphere/DB.pm Noosphere/Cache.pm Noosphere/Config.pm Noosphere/Util.pm);
            defined(do $script) or die $@ || "cannot load $script: $!";
            exit 0;
        }
        waitpid($pid, 0);
        is($? >> 8, 0, 'cron run completed') or do {
            if (open my $errors, '<', "$root/log/error-renderall") {
                diag do { local $/; <$errors> };
            }
        };
        open my $log, '<', "$root/cron.log" or die $!;
        return do { local $/; <$log> };
    };
    like($run->(), qr/retry scheduled for objects\/1\/make4ht; failures=1/, 'first failure is recorded');
    like($run->(), qr/rendering Next \(2\) \[make4ht\].*rendered 1 total/s, 'next invocation renders untouched entry');
    my $before = Noosphere::RenderQueue::load_state($statefile);
    like($run->(), qr/deferred objects\/3\/make4ht: capacity/, 'busy host pauses the worker');
    is_deeply(Noosphere::RenderQueue::load_state($statefile), $before, 'capacity does not increment failure history');

    $db = DBI->connect($dsn, '', '', { RaiseError => 1 });
    $db->do("UPDATE cache SET build=1,touched='2020-01-01' WHERE objectid=3");
    $db->disconnect();
    my $lockdir = "$root/cache/objects/3/make4ht";
    make_path($lockdir);
    my $lockpath = "$lockdir/render.lock";
    open my $lock, '>>', $lockpath or die $!;
    flock($lock, LOCK_EX) or die $!;
    utime(1, 1, $lockpath) or die $!;
    my $inode = (stat($lockpath))[1];
    like($run->(), qr/deferred objects\/3\/make4ht: render lock or build claim/,
        'an old cache claim does not override a live lock');
    is((stat($lockpath))[1], $inode, 'worker leaves the active lock inode intact');

    $db = DBI->connect($dsn, '', '', { RaiseError => 1 });
    $db->do("UPDATE objects SET outcome='ready' WHERE uid=1");
    $db->do("UPDATE cache SET touched='2020-01-01' WHERE objectid=1");
    $db->disconnect();
    $before->{objects}{make4ht}{1}{retry_at} = 0;
    Noosphere::RenderQueue::save_state($statefile, $before);
    like($run->(), qr/rendering Fails \(1\) \[make4ht\].*rendered 1 total/s, 'eligible retry can succeed');
    is_deeply(Noosphere::RenderQueue::load_state($statefile)->{objects}{make4ht}, {},
        'successful retry clears its history');
};

done_testing();

package Noosphere;
our ($test_dsn, $test_root, $dbh, $DEBUG);
sub getConfig {
    return {en_tbl=>'objects',collab_tbl=>'collab',dbms=>'MariaDB',cache_root=>"$test_root/cache"}->{$_[0]};
}
sub dbConnect { return DBI->connect($test_dsn, '', '', { RaiseError => 1 }); }
sub dbLowLevelSelect {
    my ($db,$sql) = @_;
    $sql =~ s/now\(\) - interval (\d+) SECOND/datetime('now','-$1 seconds')/g;
    my $sth = $db->prepare($sql);
    return ($sth->execute(), $sth);
}
sub dbSelect {
    my ($db,$q) = @_;
    my $sql = "SELECT $q->{WHAT} FROM $q->{FROM} WHERE $q->{WHERE}";
    $sql .= " ORDER BY $q->{'ORDER BY'}" if $q->{'ORDER BY'};
    return dbLowLevelSelect($db,$sql);
}
sub dbUpdate {
    my ($db,$q) = @_;
    return dbLowLevelSelect($db,"UPDATE $q->{WHAT} SET $q->{SET} WHERE $q->{WHERE}");
}
sub cacheObject {
    my ($table,$rec,$method,$outcome) = @_;
    $$outcome = $rec->{outcome};
    my ($build) = $dbh->selectrow_array('SELECT build FROM cache WHERE objectid=?', undef, $rec->{uid});
    die 'test renderer called without clearing a stale claim' if $build;
    $dbh->do("UPDATE cache SET touched=CURRENT_TIMESTAMP,valid=? WHERE tbl=? AND objectid=? AND method=?",
        undef, $$outcome eq 'ready' ? 1 : 0, $table, $rec->{uid}, $method);
    return $$outcome eq 'ready';
}
