#!/usr/bin/perl
use strict;
use warnings;
use Test::More;
use FindBin;
use lib "$FindBin::Bin/../../lib";
use Noosphere::MathTypography;
use Encode qw(encode);
use File::Temp qw(tempdir);

sub spaced { Noosphere::spaceMake4htDivisionSlashes($_[0]) }
sub count_slashes { my @spans = $_[0] =~ /<span class="pl-math-division-slash">/g; scalar @spans }
sub without_spacing {
    my ($html) = @_;
    $html =~ s{<style type="text/css" class="pl-math-division-spacing">.*?</style>\n}{}s;
    $html =~ s{<span class="pl-math-division-slash">(.*?)</span>}{$1}gs;
    return $html;
}

my $example = <<'HTML';
<div class="pl-make4ht-content"><p>Solution.
<span class='cmmi-12'>&#967;</span><sub><span class='cmmi-8'>e</span></sub>
= <span class='cmmi-12'>N&#945;</span><sub><span class='cmmi-8'>e</span></sub><span class='cmmi-12'>&#8725;&#120598;</span><sub><span class='cmr-8'>0</span></sub>
= 10<sup><span class='cmsy-8'>&#8722;</span><span class='cmr-8'>15</span></sup><span class='cmmi-12'>&#8725;</span>(8<span class='cmmi-12'>.</span>854
<span class='cmsy-10x-x-120'>&#215;</span>10<sup><span class='cmsy-8'>&#8722;</span><span class='cmr-8'>12</span></sup>)
</p><p>Units: C m<sup>2</sup><span class='cmmi-12'>&#8725;</span>V.
Merged cases: <span class='cmmi-12'>E&#8725;</span>(kT), <span class='cmmi-12'>1&#8725;&#958; </span>,
<span class='cmmi-12'>1&#8725;T </span> and <span class='cmmi-12'>&#958;&#8725;</span>3.</p></div>
HTML
my $fixed = spaced($example);
is(count_slashes($fixed), 7, 'ES05E9 standalone and merged inline division glyphs are all decorated');
is(without_spacing($fixed), $example, 'exponents, fonts, entities, tags and surrounding text stay byte-for-byte');
like($fixed, qr{cmmi-12'>E<span class="pl-math-division-slash">&#8725;</span></span>}, 'merged numerator is not given the slash margin');
like($fixed, qr{</span>&#120598;</span><sub>}, 'merged denominator remains outside the spaced token');
like($fixed, qr/margin-left: 0\.14em; margin-right: 0\.14em/, 'only the marked slash receives horizontal margins');
is(spaced($fixed), $fixed, 'presentation is idempotent for an already decorated cache');
my @styles = $fixed =~ /class="pl-math-division-spacing"/g;
is(scalar @styles, 1, 'one stylesheet per fragment');

for my $class (qw(cmmi-12 lmmi-10x-x-109 rm-lmmi-10 cmsy-10x-x-120 lmsy-10 cmex-10 lmex-10)) {
    for my $token ('/', '&#47;', '&#x2f;', '&#8725;', '&#008725;', '&#x2215;', '&#X02215;', '&#8260;', '&#x2044;', '&frasl;', chr(0x2215), chr(0x2044)) {
        my $input = qq{<span class="$class">a${token}b</span>};
        my $result = spaced($input);
        my $label = $token =~ /[^\x00-\x7f]/ ? sprintf('U+%04X', ord($token)) : $token;
        is(count_slashes($result), 1, "$class accepts encoded or literal math division $label");
        is(without_spacing($result), $input, 'original representation is retained');
    }
}
my $utf8 = encode('UTF-8', '<span class="cmmi-12">' . chr(0x3b1) . chr(0x2215) . chr(0x3b5) . '</span>');
is(count_slashes(spaced($utf8)), 1, 'legacy UTF-8 byte caches are accepted');
is(without_spacing(spaced($utf8)), $utf8, 'legacy UTF-8 bytes are not transcoded');

for my $input (
    '<p>1/2; 2026/11/28; /files/data.csv; https://example.org/a/b</p>',
    '<span class="cmr-12">https://example.org/a/b</span>',
    '<span class="cmtt-12">a/b</span><span class="cmti-12">and/or</span>',
    '<span class="cmmi-12" data-path="a/b" title="a/b">x</span>',
    '<span class="cmmi-12">https://example.org/a/b</span>',
    '<!-- <span class="cmmi-12">a/b</span> -->',
    '<img src="formula.png" alt="a/b" title="a/b" />',
    '<svg><text class="cmmi-12">a/b</text><foreignObject><span class="cmmi-12">a/b</span></foreignObject></svg>',
    '<math><mtext><span class="cmmi-12">a/b</span></mtext><mo>/</mo></math>',
    '<mjx-container><span class="cmmi-12">a/b</span></mjx-container>',
    '<style>.cmmi-12::before { content: "a/b"; }</style>',
    '<script>var x = "<span class=\'cmmi-12\'>a/b</span>";</script>',
) { is(spaced($input), $input, 'unrelated text, attributes, code, assets and other renderers are untouched'); }

for my $tag (qw(a pre code kbd samp textarea title noscript sup sub)) {
    my $input = qq{<$tag><span class="cmmi-12">a/b</span></$tag>};
    is(spaced($input), $input, "$tag is excluded");
}
for my $class (qw(math-display equation equation-star align align-star eqnarray eqnarray-star verbatim lstlisting)) {
    my $input = qq{<div class="$class"><span class="cmmi-12">a/b</span></div>};
    is(spaced($input), $input, "$class is excluded");
}
my $nested = '<span class="cmmi-12"><a href="a/b">a/b</a><img src="a/b.png" /><br />x/y</span>';
is(count_slashes(spaced($nested)), 1, 'void elements and a closed link do not corrupt math context');
is(without_spacing(spaced($nested)), $nested, 'void elements, attributes and link label are retained');
is(spaced(''), '', 'empty fragment is unchanged');
is(spaced(undef), undef, 'undefined fragment is unchanged');

# Test the actual cache-read entry point without Apache, a database or TeX.
my $dir = tempdir(CLEANUP => 1);
my $cache_path = "$dir/objects/1643/make4ht";
require File::Path;
File::Path::make_path($cache_path);
open my $out, '>', "$cache_path/physicslibrary.html" or die $!;
print {$out} $example;
close $out;
sub getConfig { $_[0] eq 'cache_root' ? $dir : 'physicslibrary.html' }
sub readFile { open my $fh, '<', $_[0] or die $!; local $/; return <$fh> }
open my $module, '<', "$FindBin::Bin/../../lib/Noosphere/Latex.pm" or die $!;
my $source = do { local $/; <$module> };
close $module;
my ($reader) = $source =~ /^(sub getRenderedObjectHtml \{.*?)(?=^sub |\z)/ms;
die 'cache reader not found' unless $reader;
eval $reader;
die $@ if $@;
is(getRenderedObjectHtml('objects', 1643, 'make4ht'), $fixed, 'existing valid cache is formatted on read without a rerender');
is(readFile("$cache_path/physicslibrary.html"), $example, 'cache read does not rewrite stored bytes');
for my $method (qw(l2h pdf png src)) {
    File::Path::make_path("$dir/objects/1643/$method");
    open my $fh, '>', "$dir/objects/1643/$method/physicslibrary.html" or die $!;
    print {$fh} $example;
    close $fh;
    is(getRenderedObjectHtml('objects', 1643, $method), $example, "$method cache presentation is unchanged");
}

if (my $path = $ENV{MAKE4HT_DIVISION_TEST_PAGE}) {
    open my $page, '>', $path or die $!;
    print {$page} '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Inline division spacing regression</title>';
    print {$page} '<style>body{font:18px/1.7 Georgia,serif;margin:24px;max-width:52em}h1{font-size:24px}h2{font-size:20px}.cmmi-12{font-style:italic}sup,sub{font-size:.7em}section{margin:24px 0}pre{white-space:pre-wrap}</style></head><body>';
    print {$page} '<h1>Inline division spacing</h1><section id="before"><h2>Before</h2>' . $example . '</section>';
    print {$page} '<section id="after"><h2>After</h2>' . $fixed . '</section><p id="prose">Unchanged: https://example.org/a/b and 2026/11/28.</p></body></html>';
    close $page;
}
done_testing();
