#!/usr/bin/perl
package Noosphere;
use strict;
use warnings;
use Test::More;
use FindBin;
use lib "$FindBin::Bin/../../lib";
use Noosphere::RenderLog;
use Noosphere::Charset;
use Noosphere::Morphology;
use Unicode::String qw(latin1 utf8 utf16);
our (%ICHAR_TO_ASCII, $dbh);

sub load_source {
    my ($file, @names) = @_;
    open my $fh, '<', "$FindBin::Bin/../../lib/Noosphere/$file.pm" or die $!;
    my $source = do { local $/; <$fh> };
    close $fh;
    if ($file eq 'Util') {
        my ($map) = $source =~ /^(%ICHAR_TO_ASCII=\(.*?^\);)/ms;
        die 'Missing character map' unless defined $map;
        eval $map;
        die $@ if $@;
    }
    for my $name (@names) {
        my ($body) = $source =~ /^(sub \Q$name\E\s*\{.*?)(?=^sub |\z)/ms;
        die "Missing $name" unless defined $body;
        eval $body;
        die $@ if $@;
    }
}
load_source('Util', qw(UTF8ToAscii UTF8ToLatin1 latin1ToAscii inset));
load_source('Latex', qw(escapeMathSimple unescapeMathSimple));
load_source('Indexing', qw(swaptitle getwordlist isstopword));
load_source('Crossref', qw(addterm generateterms xrefTitleInvalidate xrefRequiredTitleWords));

# Fail quickly on the old recursive path instead of exhausting the test host.
local $SIG{ALRM} = sub { die "term expansion timed out\n" };
alarm 10;
my @warnings;
local $SIG{__WARN__} = sub {
    die $_[0] if $_[0] =~ /Deep recursion/;
    push @warnings, $_[0];
};

for my $capture ('mechanics', "Euler's", '$x$') {
    for my $blank (undef, '', ' ', "\t\n") {
        my %terms;
        my $ok = eval {
            $capture =~ /(.+)/;
            addterm(\%terms, $blank, 0);
            1;
        };
        ok($ok, "blank term terminates with inherited capture $capture") or diag $@;
        is_deeply(\%terms, {}, 'blank term adds no index entry');
    }
}

my %terms;
addterm(\%terms, '  vector spaces  ', 1);
is_deeply($terms{vector}{'vector spaces'}, [1], 'outer whitespace is normalized');
is_deeply($terms{vector}{'vector space'}, [1], 'plural expansion still works');
addterm(\%terms, "Euler's equations", 2);
is_deeply($terms{euler}{'Euler equation'}, [2], 'converging possessive/plural paths expand once');
addterm(\%terms, 'Euler equation', 3);
is_deeply($terms{euler}{'Euler equation'}, [2, 3], 'distinct concepts sharing a title are retained');
addterm(\%terms, '$x$ spaces', 4);
ok(exists $terms{x}{'x space'}, 'math and plural aliases are retained');
addterm(\%terms, 'Euler, Leonhard', 5);
is_deeply($terms{leonhard}{'Leonhard Euler'}, [5], 'index-form title still swaps');
addterm(\%terms, 'Schr\"odinger equations', 6);
my $utf8_title = TeXtoUTF8('Schr\"odinger equation');
my ($utf8_prefix) = $utf8_title =~ /^(\S+)/;
ok(exists $terms{lc($utf8_prefix)}{$utf8_title}, 'TeX-to-UTF8 accent alias is retained');

{
    no warnings 'redefine';
    local *getnonmathy = sub { return $_[0] };
    my %cycle;
    my $ok = eval { addterm(\%cycle, '$x$', 7); 1 };
    ok($ok, 'unchanged recursive transformation terminates') or diag $@;
    is_deeply($cycle{'$x$'}{'$x$'}, [7], 'cycle does not duplicate concept references');
}

# Exercise the actual caller with a mocked DB, including a legacy blank defines row.
$INC{'Noosphere/Encyclopedia.pm'} = __FILE__;
sub getConfig {
    my ($key) = @_;
    return 'objindex' if $key eq 'index_tbl';
    return 'wordidx' if $key eq 'widx_tbl';
    return [qw(of to and)] if $key eq 'stopwords';
    return 'objects';
}
sub dbSelect { return (1, 'statement') }
sub dbGetRows {
    return (
        { objectid => 872, type => 1, title => 'Example' },
        { objectid => 1307, type => 1, title => 'Degrees of Freedom in Mechanics' },
        { objectid => 1307, type => 2, title => 'M00-07G' },
        { objectid => 872, type => 3, title => '' },
    );
}
for my $logging (0, 1) {
    local $Noosphere::RenderLog::CURRENT = Noosphere::RenderLog::context($logging, 'objects', 1307, 'make4ht');
    my @result;
    my $ok = eval {
        'mechanics' =~ /(.+)/;
        @result = Noosphere::RenderLog::run('xref.terms', sub {
            generateterms(1307, ['M00-07G', 'Degrees of Freedom in Mechanics', '']);
        });
        1;
    };
    ok($ok, "full term generation terminates with logging=$logging") or diag $@;
    ok($result[0] && exists $result[0]{degrees}, 'valid article remains indexed');
    ok($result[0] && !exists $result[0]{''}, 'no blank prefix is indexed');
}
my @unexpected = grep { !/^PL_RENDER / } @warnings;
is_deeply(\@unexpected, [], 'no undefined-capture or recursion warnings');
alarm 0;

my $incident = 'From Electrostatics to Electrical Measurements, Circuits, and RF Engineering';
is_deeply([xrefRequiredTitleWords($incident)], [qw(electrostatics electrical rf)],
    'incident title gives literal requirements beyond the common first word');
is_deeply([xrefRequiredTitleWords('center of mass relation')], ['mass'],
    'ordinary cross-reference keeps its interior term');
is_deeply([xrefRequiredTitleWords('Euler Formula, Leonhard')], ['euler'],
    'requirements follow the renderer index-form title swap');
is_deeply([xrefRequiredTitleWords('vector spaces')], [],
    'two-word titles retain the legacy lookup');
is_deeply([xrefRequiredTitleWords('Schr\"odinger wave equation')], [],
    'TeX and encoding aliases retain the legacy lookup');

subtest 'publication invalidates only matching candidates' => sub {
    plan skip_all => 'optional DBD::SQLite needed to exercise the candidate query'
        unless eval { require DBI; require DBD::SQLite; 1 };

    local $dbh = DBI->connect('dbi:SQLite:dbname=:memory:', '', '', { RaiseError => 1 });
    $dbh->do('CREATE TABLE objects (uid INTEGER PRIMARY KEY, data TEXT)');
    $dbh->do('CREATE TABLE wordidx (wid INTEGER, objectid INTEGER, tbl TEXT)');
    $dbh->do('CREATE TABLE words (uid INTEGER, word TEXT)');
    load_source('Indexing', 'getwid');

    $dbh->do("INSERT INTO words VALUES (1,'from'),(2,'center'),(3,'vector')");
    my @source = (
        [10, 'From a previous example, we obtain the result.'],
        [11, "\\textbf{$incident}"],
        [12, 'From electrostatics we can build electrical devices.'],
        [13, 'Center of \emph{mass} relations are useful.'],
        [14, 'Center the wheel in the frame.'],
        [15, 'Vector spaces are useful.'],
        [16, $incident],
    );
    $dbh->do('INSERT INTO objects VALUES (?,?)', undef, @$_) for @source;
    $dbh->do("INSERT INTO wordidx VALUES (1,10,'objects'),(1,11,'objects'),
        (1,11,'objects'),(1,12,'objects'),(2,13,'objects'),(2,14,'objects'),
        (3,15,'objects'),(1,16,'collab')");

    my (@build, @valid);
    no warnings qw(redefine once);
    local *dbSelect = sub {
        my ($db, $q) = @_;
        my $sth = $db->prepare("SELECT $q->{WHAT} FROM $q->{FROM} WHERE $q->{WHERE}");
        return ($sth->execute(), $sth);
    };
    local *setbuildflag_off = sub { push @build, [@_] };
    local *setvalidflag_off = sub { push @valid, [@_] };
    xrefTitleInvalidate($incident, 'objects');
    is_deeply(\@valid, [['objects', 11]],
        'rejects common-word and partial hits; formatted source and duplicate postings work');
    is_deeply(\@build, \@valid, 'matches retain the existing all-method cache reset');
    like($warnings[-1], qr/^PL_XREF_INVALIDATE .* required_words=3 articles=1/,
        'logs the candidate count without dumping the title or source');

    @valid = ();
    xrefTitleInvalidate('center of mass relation', 'objects');
    is_deeply(\@valid, [['objects', 13]], 'keeps a formatted reference with a plural ending');
    @valid = ();
    xrefTitleInvalidate('vector spaces', 'objects');
    is_deeply(\@valid, [['objects', 15]], 'short titles still invalidate');
    @valid = ();
    xrefTitleInvalidate('unknown title', 'objects');
    is_deeply(\@valid, [], 'missing dictionary word is still a no-op');
};
done_testing();
