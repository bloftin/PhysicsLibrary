#!/usr/bin/perl
package Noosphere;
use strict;
use warnings;
use FindBin;
use Test::More;

my $root = "$FindBin::Bin/../..";
our $dbh;
my @queries;
my @lookups;
my $table = 'objects';
sub getConfig { return {en_tbl => $table, xref_tbl => 'links', main_url => 'https://example.test'}->{$_[0]}; }
sub errorMessage { 'ERROR: '.$_[0] }
sub paddingTable { $_[0] }
sub clearBox { join(': ', @_) }
sub getidbyname { push @lookups, [@_]; return $_[0] eq 'Motion' ? 839 : -1; }
sub lookupfield { return 'Motion'; }
sub dbSelect { push @queries, $_[1]; return (1, 'statement'); }
sub dbGetRows { return ({fromid => 1, title => 'Source article', name => 'SourceArticle', username => 'Author', userid => 2}); }

for my $spec (['Crossref.pm', 'xrefGetLinksTo'], ['Encyclopedia.pm', 'getEnRefsTo']) {
    open my $in, '<', "$root/lib/Noosphere/$spec->[0]" or die $!;
    my $source = do {local $/; <$in>};
    my ($sub) = $source =~ /(^sub \Q$spec->[1]\E\b.*?)(?=^sub |\z)/ms;
    die "Missing $spec->[1]" unless defined $sub;
    eval $sub;
    die $@ if $@;
}
for my $params ({id => 839}, {from => '', id => 839}, {from => 'objects', id => 839}, {name => 'Motion'}) {
    @queries = ();
    like(getEnRefsTo($params), qr/Source article.*Author/, 'reference list is rendered');
    is(scalar @queries, 1, 'one valid incoming-reference query');
    is($queries[0]{FROM}, 'links,objects,users', 'collection identifier is never empty');
    like($queries[0]{WHERE}, qr/links\.toid=839 and links\.totbl='objects'/, 'object and destination collection preserved');
    unlike($queries[0]{WHAT}, qr/(?:^|,)\./, 'no identifierless .title/.userid/.name columns');
}
is_deeply($lookups[-1], ['Motion','objects'], 'name resolution uses the same collection as the query');
for my $params ({}, {from => 'books', id => 839}, {from => 'objects,users', id => 839}, {id => '839 OR 1=1'}, {name => 'Missing'}) {
    @queries = ();
    like(getEnRefsTo($params), qr/^ERROR:/, 'invalid reference target is rejected');
    is(scalar @queries, 0, 'invalid collection/id cannot build SQL');
}
$table = 'encyclopedia'; @queries = ();
getEnRefsTo({id => 839});
is($queries[0]{FROM}, 'links,encyclopedia,users', 'default respects a configured encyclopedia collection');
done_testing();
