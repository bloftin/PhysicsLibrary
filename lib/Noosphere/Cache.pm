package Noosphere;

use strict;
use Noosphere::RenderLog;
	
require Noosphere::Filebox;
require Noosphere::Encyclopedia;
require Noosphere::Crossref;
require Noosphere::Layout;
require Noosphere::Latex;
require Noosphere::PDF;
require Noosphere::TemplateNS;

# entry point for getting an image which is a single TeX math object.
#
sub getRenderedContentImage	{
	my $math = shift;
	my $variant = shift;
	my $make = shift;

	my ($url, $align) = getRenderedContentImageURL($math, $variant, $make);

	# return the HTML for the image URL to the image 
	return "<img title=\"\$".qhtmlescape($math)."\$\" alt=\"\$".qhtmlescape($math)."\$\" align=\"$align\" border=\"0\" src=\"$url\" />";
}

# get the URL (and align) for an image of a single TeX math environment object
#
sub getRenderedContentImageURL	{
	my $math = shift;
	my $variant = shift;
	my $make = shift || getConfig('single_render_variants');

	# render the math if it isn't in the db
	# 
	if (!variant_exists($math, $variant)) {
		singleRenderLaTeX($math, $make);
	} 

	# get unique id of the image variant
	my $id = lookupfield(getConfig('rendered_tbl'), "uid", "imagekey='".sq($math)."' and variant='".sq($variant)."'");

	# get the align mode
	my $align = lookupfield(getConfig('rendered_tbl'), "align", "imagekey='".sq($math)."' and variant='".sq($variant)."'") || 'bottom';

	# return the URL and alignment
	#
	return (getConfig("main_url")."/?op=getimage&amp;id=$id", $align);
}

# get image data from database based on its id
# 
sub getImage {
	my $id = shift;

	my $image = lookupfield(getConfig('rendered_tbl'), "image", "uid=$id");

	return $image;
}

# main entry point for full rendering of a document. returns some HTML which
# can be output to display the rendered docuemnt.
#
sub getRenderedContentHtml {
	my $table = shift;
	my $rec = shift;
	my $method = shift || getDefaultRenderMethod();	 # default default

	my $html = '';
	
	my ($valid,$build) = getcacheflags($table, $rec->{'uid'}, $method);
	
	if ($valid == 0) {
		if (!getConfig('on_demand_rendering_enabled')) {
			return "<br />This entry needs to be rendered, but on-demand rendering is temporarily disabled while Physics Library is under heavy load. Please try again later.<br />";
		}

		#dwarn "object not valid, rerender/build";
		if (! cacheObject($table, $rec, $method)) {
			$html .= "<br />Rendering is already in progress or could not be completed. Please try again shortly.<br />";
			return $html;
		}
	}

	# read in the planetmath.html file for the method
	#
	return getRenderedObjectHtml($table, $rec->{'uid'}, $method);
}

# build an object and place it in the cache
#
sub cacheObject {	
	my $table = shift;
	my $rec = shift;
	my $method = shift;
	# The background worker needs the reason without changing the boolean API.
	my $outcome = shift || \my $unused_outcome;
	my $id = $rec->{'uid'};
	local $Noosphere::RenderLog::CURRENT = Noosphere::RenderLog::context(
		getConfig('render_stage_logging'), $table, $id, $method);
	return Noosphere::RenderLog::run('cache.object', sub {
	my ($valid,$build) = getcacheflags($table,$id,$method);

	# Do not hold an Apache worker while another request renders this object.
	$$outcome = 'busy';
	return 0 if ($build == 1);

	# The flag read above is advisory. Claim the build with one conditional
	# update so concurrent requests cannot render into the same directory.
	if (!setbuildflag_on($table, $id, $method)) {
		($valid,$build) = getcacheflags($table,$id,$method);
		$$outcome = 'ready' if $valid;
		return $valid ? 1 : 0;
	}

	print "not valid and not building, so build it\n";
	my $render_ok = 0;
	my $render_error = '';
	$$outcome = 'failed';

	eval {
		Noosphere::RenderLog::run('cache.cleanup', sub { cleanCache($table, $id, $method) });
		Noosphere::RenderLog::run('cache.filebox', sub { cacheFileBox($table, $id, $method) });

		if ($table eq getConfig('en_tbl')) {
			print "prepareEntryForRendering start\n";
			my ($output, $links) = Noosphere::RenderLog::run('cache.prepare', sub { prepareEntryForRendering(
				0,
				$rec->{'preamble'},
				$rec->{'data'},
				$method,
				$rec->{'title'},
				[@{getSynonymsList($rec->{'uid'})},@{getDefinesList($rec->{'uid'})}],
				$table,
				$rec->{'uid'},
				classstring($table,$rec->{'uid'})) });
			print "prepareEntryForRendering end\n";
			$output = Noosphere::RenderLog::run('cache.pdf_presentation', sub { prepareCachedPDF($output, $table, $rec) }) if ($method eq 'pdf');
			print "renderLaTeX start\n";
			$render_ok = Noosphere::RenderLog::run('cache.render', sub { renderLaTeX($table, $rec->{'uid'}, $output, $method, $rec->{'name'}, $outcome) });
			print "renderLaTeX end\n";
			print "writeLinksToFile start\n";
			Noosphere::RenderLog::run('cache.write_links', sub { writeLinksToFile($table, $id, $method, $links) });
			print "writeLinksToFile end\n";
		}

		elsif ($table eq getConfig('collab_tbl')) {
			print "prepareCollabForRendering start\n";
			my ($output, $links) = Noosphere::RenderLog::run('cache.prepare_collab', sub { prepareCollabForRendering(
				$rec->{'data'},
				$method,
				$rec->{'title'},
				$table,
				$rec->{'uid'}) });
			print "prepareCollabForRendering end\n";
			$output = Noosphere::RenderLog::run('cache.pdf_presentation', sub { prepareCachedPDF($output, $table, $rec) }) if ($method eq 'pdf');
			print "renderLaTeX coolab_tbl start\n";
			my $name = normalize($rec->{'title'});
			$render_ok = Noosphere::RenderLog::run('cache.render', sub { renderLaTeX($table, $rec->{'uid'}, $output, $method, $name, $outcome) });
			print "renderLaTeX coolab_tbl end\n";
			print "writeLinksToFile start\n";
			Noosphere::RenderLog::run('cache.write_links', sub { writeLinksToFile($table, $id, $method, $links) });
			print "writeLinksToFile end\n";
		}
		1;
	} or $render_error = $@ || 'unknown render error';

	if ($render_error ne '') {
		$$outcome = 'failed';
		dwarn("render raised an exception for $table/$id/$method: $render_error");
		setvalidflag_off($table, $id, $method);
		setbuildflag_off($table, $id, $method);
		return 0;
	}

	if ($render_ok) {
		$$outcome = 'ready';
		print "setvalidflag_on start\n";
		setvalidflag_on($table, $id, $method);
		print "setvalidflag_on end\n";
		print "setbuildflag_off start\n";
		setbuildflag_off($table, $id, $method);
		print "setbuildflag_off end\n";
	} else {
		dwarn("render failed for $table/$id/$method; leaving cache invalid") if $$outcome eq 'failed';
		print "setvalidflag_off start\n";
		setvalidflag_off($table, $id, $method);
		print "setvalidflag_off end\n";
		print "setbuildflag_off start\n";
		setbuildflag_off($table, $id, $method);
		print "setbuildflag_off end\n";
		return 0;
	}

	return 1;
	});
}

# Read one brace-delimited LaTeX argument, preserving nested groups.  This is
# used when native renderers transform Noosphere's HTML-only link commands.
#
sub readBracedLaTeXArgument {
	my $text = shift;
	my $start = shift;

	return (undef, undef)
		if (!defined($start) || substr($text, $start, 1) ne '{');

	my $depth = 1;
	my $content_start = $start + 1;
	my $i = $content_start;
	my $length = length($text);

	while ($i < $length) {
		my $char = substr($text, $i, 1);

		# Skip an escaped character so \{ and \} do not affect brace depth.
		if ($char eq '\\') {
			$i += 2;
			next;
		}

		if ($char eq '{') {
			$depth++;
		} elsif ($char eq '}') {
			$depth--;
			if ($depth == 0) {
				return (
					substr($text, $content_start, $i - $content_start),
					$i + 1
				);
			}
		}

		$i++;
	}

	return (undef, undef);
}

# Replace a two-argument LaTeX command while respecting nested braces in each
# argument.  The replacer receives the visible anchor and URL arguments.
#
sub replaceTwoArgRenderCommand {
	my $latex = shift;
	my $command = shift;
	my $replacer = shift;
	my $offset = 0;

	while ((my $start = index($latex, $command, $offset)) >= 0) {
		my $pos = $start + length($command);
		$pos++ while ($pos < length($latex) && substr($latex, $pos, 1) =~ /\s/);

		my ($anchor, $after_anchor) = readBracedLaTeXArgument($latex, $pos);
		if (!defined($after_anchor)) {
			$offset = $pos;
			next;
		}

		$pos = $after_anchor;
		$pos++ while ($pos < length($latex) && substr($latex, $pos, 1) =~ /\s/);

		my ($url, $after_url) = readBracedLaTeXArgument($latex, $pos);
		if (!defined($after_url)) {
			$offset = $pos;
			next;
		}

		my $replacement = $replacer->($anchor, $url);
		substr($latex, $start, $after_url - $start, $replacement);
		$offset = $start + length($replacement);
	}

	return $latex;
}

# Return the canonical YouTube video identifier for a supported author input.
# The renderer only emits embeds for recognized YouTube URLs or bare IDs.
sub youtubeVideoId {
	my $source = shift;
	return undef unless defined($source);

	$source =~ s/\\&/&/g;
	return $source if ($source =~ /\A[A-Za-z0-9_-]{11}\z/);
	return $1 if ($source =~ m{\Ahttps?://(?:www\.)?youtu\.be/([A-Za-z0-9_-]{11})(?:[/?#].*)?\z}i);
	return $1 if ($source =~ m{\Ahttps?://(?:www\.)?youtube(?:-nocookie)?\.com/(?:embed|shorts)/([A-Za-z0-9_-]{11})(?:[/?#].*)?\z}i);
	return $1 if ($source =~ m{\Ahttps?://(?:www\.)?youtube\.com/watch\?(?:[^#]*?&)?v=([A-Za-z0-9_-]{11})(?:[&#].*)?\z}i);

	return undef;
}

# Convert the author-facing \PMyoutube command into a safe renderer-specific
# representation. make4ht receives a responsive iframe; other renderers get
# a standard external link.
sub prepareYouTubeEmbeds {
	my $latex = shift;
	my $method = shift;
	my $has_embed = 0;

	$latex = replaceTwoArgRenderCommand($latex, '\\PMyoutube', sub {
		my ($source, $caption) = @_;
		my $video_id = youtubeVideoId($source);

		return '\\textbf{[Invalid YouTube video URL or ID]}' unless defined($video_id);
		if ($method eq 'make4ht') {
			$has_embed = 1;
			return "\\PLYouTubeEmbed{$video_id}{$caption}";
		}

		return "\\PMlinkexternal{$caption}{https://www.youtube.com/watch?v=$video_id}";
	});

	return ($latex, $has_embed);
}

sub youtubeEmbedMacro {
	return <<'EOF';
\providecommand{\PLYouTubeEmbedHTML}[1]{%
  \begingroup
  \edef\PLYouTubeEmbedCode{%
    \endgroup
    \noexpand\HCode{<div class="pl-youtube"><iframe class="pl-youtube-frame" src="https://www.youtube-nocookie.com/embed/#1" title="Embedded YouTube video" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>}%
  }%
  \PLYouTubeEmbedCode
}
\providecommand{\PLYouTubeEmbed}[2]{%
  \ifdefined\HCode
    \PLYouTubeEmbedHTML{#1}%
    \par\noindent\emph{#2}\par
  \else
    \href{https://www.youtube.com/watch?v=#1}{#2}%
  \fi
}
EOF
}

sub addYouTubeEmbedSupport {
	my $preamble = shift;

	$preamble = addHyperrefPackage($preamble);
	return $preamble if ($preamble =~ /\\(?:providecommand|newcommand|renewcommand)\s*\{\\PLYouTubeEmbed\}/);

	return $preamble . "\n" . youtubeEmbedMacro();
}

sub addYouTubeEmbedSupportToDocument {
	my $latex = shift;

	return $latex if ($latex =~ /\\(?:providecommand|newcommand|renewcommand)\s*\{\\PLYouTubeEmbed\}/);
	$latex = addPDFLinkSupportToDocument($latex);
	my $macro = youtubeEmbedMacro();
	if ($latex =~ /\\begin\{document\}/) {
		$latex =~ s/(\\begin\{document\})/$macro$1/s;
	} else {
		$latex = $macro . $latex;
	}

	return $latex;
}

# Page-image PNGs cannot preserve hyperlinks, so flatten Noosphere's link
# commands to their visible anchor text.
#
sub stripNativeRenderLinks {
	my $latex = shift;

	foreach my $command ('\\htmladdnormallink', '\\PMlinkexternal') {
		$latex = replaceTwoArgRenderCommand($latex, $command, sub {
			my ($anchor, $url) = @_;
			return $anchor;
		});
	}

	return $latex;
}

# LaTeX2HTML understands \htmladdnormallink but not PhysicsLibrary's
# \PMlinkexternal command unless an entry preamble happens to define it.
#
sub convertL2HRenderLinks {
	my $latex = shift;

	$latex = replaceTwoArgRenderCommand($latex, '\\PMlinkexternal', sub {
		my ($anchor, $url) = @_;
		return "\\htmladdnormallink{$anchor}{$url}";
	});

	return $latex;
}

# PDF and make4ht output can preserve links natively.  Convert Noosphere's
# link commands into hyperref's \href command.
# protectURL() and protectAnchor() HTML-escape ampersands for non-l2h methods,
# so translate them back to the appropriate LaTeX forms here.
#
sub convertHyperrefRenderLinks {
	my $latex = shift;

	foreach my $command ('\\htmladdnormallink', '\\PMlinkexternal') {
		$latex = replaceTwoArgRenderCommand($latex, $command, sub {
			my ($anchor, $url) = @_;
			$anchor =~ s/&amp;/\\&/g;
			$url =~ s/&amp;/&/g;

			return "\\href{$url}{$anchor}";
		});
	}

	return $latex;
}

sub prepareCachedPDF {
	my ($latex, $table, $rec) = @_;
	my $owner = {};
	if (defined($rec->{userid}) && $rec->{userid} =~ /^\d+$/ && $rec->{userid} > 0) {
		my ($rv, $sth) = dbSelect($dbh, {
			WHAT => 'username, forename, surname, active',
			FROM => getConfig('user_tbl'),
			WHERE => "uid=$rec->{userid}",
		});
		$owner = $sth->fetchrow_hashref() || {};
		$sth->finish();
	}
	return pdfDocumentPresentation($latex, {
		%$rec, owner => $owner,
		authors => [getAuthorList($table, $rec->{uid})],
		license_url => getConfig('main_url') . '/?op=license',
		url => getConfig('main_url') . "/?op=getobj&from=$table&id=$rec->{uid}",
		logo => getConfig('base_dir') . '/data/images/physicslibrarylogotransparent.png',
	});
}

sub addHyperrefPackage {
	my $preamble = shift;

	if (!defined($preamble) || $preamble !~ /\\usepackage(?:\[[^\]]*\])?\{(?:html|hyperref)\}/) {
		$preamble = '' if (!defined($preamble));
		$preamble .= "\n\\usepackage[colorlinks=true,linkcolor=blue,citecolor=blue,urlcolor=blue]{hyperref}\n";
	}

	return $preamble;
}

sub stripHtmlPackage {
	my $latex = shift;

	return $latex if (!defined($latex));

	my $strip = sub {
		$_[0] =~ s/^[^\S\r\n]*\\(?:usepackage|RequirePackage)(?:\[[^\]\r\n]*\])?\{html\}[^\S\r\n]*(?:%[^\r\n]*)?(?:\r?\n|$)//mg;
	};

	if ($latex =~ /\A(.*?\\begin\{document\})(.*)\z/s) {
		my ($preamble, $body) = ($1, $2);
		$strip->($preamble);
		return $preamble . $body;
	}

	$strip->($latex);

	return $latex;
}

sub addPDFLinkSupport {
	my $preamble = shift;

	$preamble = addHyperrefPackage($preamble);
	if ($preamble !~ /\\(?:providecommand|newcommand|renewcommand)\s*\{\\PMlinkexternal\}/) {
		$preamble .= "\n\\providecommand{\\PMlinkexternal}[2]{%\n";
		$preamble .= "  \\href{#2}{#1}%\n";
		$preamble .= "}\n";
	}

	return $preamble;
}

sub addPDFLinkSupportToDocument {
	my $latex = shift;

	return $latex if (!defined($latex));

	$latex = stripHtmlPackage($latex);

	if ($latex !~ /\\usepackage(?:\[[^\]]*\])?\{(?:html|hyperref)\}/) {
		my $package = "\\usepackage[colorlinks=true,linkcolor=blue,citecolor=blue,urlcolor=blue]{hyperref}\n";
		if ($latex =~ /\\begin\{document\}/) {
			$latex =~ s/(\\begin\{document\})/$package$1/s;
		} else {
			$latex = $package . $latex;
		}
	}

	return $latex;
}

sub stripCommentEnvironments {
	my $latex = shift;

	return $latex if (!defined($latex));

	$latex =~ s/^[^\S\r\n]*\\begin\{comment\}.*?\\end\{comment\}[^\S\r\n]*(?:\r?\n|$)//msg;

	return $latex;
}

sub prepareCollabForRendering {
	my $latex = shift;
	my $method = shift;
	my $title = shift;
	my $table = shift;
	my $id = shift;
	local $Noosphere::RenderLog::CURRENT = Noosphere::RenderLog::context(
		getConfig('render_stage_logging'), $table, $id, $method);
	return Noosphere::RenderLog::run('prepare.collab', sub {

	return ($latex, '') if ($method eq 'src');

	my ($linked, $links) = crossReferenceLaTeX(
		0,
		$latex,
		$title,
		$method,
		[],
		-1,
		'');
	$linked = dolinktofile($linked, $table, $id);
	my $has_youtube;
	($linked, $has_youtube) = Noosphere::RenderLog::run('prepare.embeds', sub { prepareYouTubeEmbeds($linked, $method) });

	if ($method eq 'png') {
		$latex = stripNativeRenderLinks($linked);
	} elsif ($method eq 'l2h') {
		$latex = convertL2HRenderLinks($linked);
	} elsif ($method eq 'pdf' || $method eq 'make4ht') {
		$latex = convertHyperrefRenderLinks($linked);
		$latex = addPDFLinkSupportToDocument($latex) if ($latex =~ /\\href\s*\{/);
		$latex = addYouTubeEmbedSupportToDocument($latex) if ($method eq 'make4ht' && $has_youtube);
	} else {
		$latex = $linked;
	}

	$latex = stripCommentEnvironments($latex);

	return ($latex, $links);
	});
}

# prepares an entry for rendering :
#	- combine with template
#	- get supplementary packages
#	- do cross-referencing
#
sub prepareEntryForRendering {
	my $newent = shift;	 # new entry flag
	my $preamble = shift;
	my $latex = shift;
	my $method = shift;
	my $title = shift;
	my $syns = shift;
	my $table = shift;
	my $id = shift;
	my $class = shift;
	local $Noosphere::RenderLog::CURRENT = Noosphere::RenderLog::context(
		getConfig('render_stage_logging'), $table, $id, $method);
	return Noosphere::RenderLog::run('prepare.entry', sub {
	
	#dwarn "prepareEntryForRendering start cwd: $CWD";
	my $file = getConfig('entry_template');
	my $template = Noosphere::RenderLog::run('prepare.template_load', sub { new TemplateNS($file) });
 
	# handle cross-referencing 
	#
	my ($linked,$links) = Noosphere::RenderLog::run('prepare.crossref', sub { crossReferenceLaTeX($newent,$latex,$title,$method,$syns,$id,$class) });
	$linked = Noosphere::RenderLog::run('prepare.file_links', sub { dolinktofile($linked,$table,$id) });
	my $has_youtube;
	($linked, $has_youtube) = Noosphere::RenderLog::run('prepare.embeds', sub { prepareYouTubeEmbeds($linked, $method) });
	
	# png uses the pre-processed output; hyperlink directives are flattened to
	# their visible text because page images do not preserve clickable links.
	#
	if ($method eq "png") {
		$latex = stripNativeRenderLinks($linked);
		$preamble = stripHtmlPackage($preamble);
		$preamble = addPDFLinkSupport($preamble) if ($latex =~ /\\(?:href|PMlinkexternal)\s*\{/);
	}
	
	# l2h uses the cross-referenced text as primary output
	#
	if ($method eq "l2h") {
		$latex = convertL2HRenderLinks($linked);
	}

	# PDF uses native hyperref links rather than the old MAP/image-map path.
	#
	if ($method eq "pdf") {
		$latex = Noosphere::RenderLog::run('prepare.hyperlinks', sub { convertHyperrefRenderLinks($linked) });
		$preamble = stripHtmlPackage($preamble);
		$preamble = addPDFLinkSupport($preamble) if ($latex =~ /\\(?:href|PMlinkexternal)\s*\{/);
	}

	# make4ht handles hyperref links cleanly; the old html package command is
	# latex2html-specific and can render as plain text.
	#
	if ($method eq "make4ht") {
		$latex = Noosphere::RenderLog::run('prepare.hyperlinks', sub { convertHyperrefRenderLinks($linked) });
		$preamble = stripHtmlPackage($preamble);
		$preamble = addPDFLinkSupport($preamble) if ($latex =~ /\\(?:href|PMlinkexternal)\s*\{/);
		$preamble = addYouTubeEmbedSupport($preamble) if ($has_youtube);
	}

	# calculate supplementary packages to add. This currently only includes
	# the legacy latex2html html package, so keep it out of native renderers.
	#
	my $packages = '';
	$packages = supplementaryPackages($latex,getConfig('latex_packages'),getConfig('latex_params')) if ($method eq "l2h");
	$latex = stripCommentEnvironments($latex) if ($method ne "src");
	
	# combine with template
	#
	$template->setKeys('preamble' => $preamble, 'math' => $latex);
	if (nb($packages)) { $template->setKey('packages', $packages) if (nb($packages)); }

	#dwarn "prepareEntryForRendering end cwd: $CWD";

	if ( $method eq "src" ) {
		return ($latex,$links);
	} else {
		my $returnTemplate = Noosphere::RenderLog::run('prepare.template_expand', sub { $template->expand() });
		$returnTemplate = stripHtmlPackage($returnTemplate) if ($method eq "pdf" || $method eq "png" || $method eq "make4ht");
		#dwarn "links:\n $links";
		#dwarn "prepareEntryForRendering template:\n$returnTemplate";
		return ($returnTemplate,$links);
	}
	});
}

# cache flag util functions
#
sub setbuildflag_on {
	my $table = shift;
	my $id = shift;
	my @methods = @_;

	my $ctbl = getConfig('cache_tbl');

	my $methodq = '';
	$methodq = " and (".join(' or ',map("method='$_'",@methods)).")" if (@methods);

	(my $rv, my $sth) = dbUpdate($dbh,{WHAT => $ctbl, SET => 'build=1, touched=CURRENT_TIMESTAMP',
		 WHERE => "tbl='$table' and objectid=$id and valid=0 and build=0 $methodq"});
	$sth->finish();
	return (defined($rv) && $rv > 0) ? 1 : 0;
}

sub setbuildflag_off {
	my $table = shift;
	my $id = shift;
	my @methods = @_;
	
	my $ctbl = getConfig('cache_tbl');

	my $methodq = '';
	$methodq = " and (".join(' or ',map("method='$_'",@methods)).")" if (@methods);

	(my $rv, my $sth) = dbUpdate($dbh,{WHAT => $ctbl, SET => 'build=0, touched=CURRENT_TIMESTAMP',
		 WHERE => "tbl='$table' and objectid=$id $methodq"}); 
	$sth->finish();
}
									 
sub setvalidflag_on {
	my $table = shift;
	my $id = shift;
	my @methods = @_;
 
	my $ctbl = getConfig('cache_tbl');

	my $methodq = '';
	$methodq = " and (".join(' or ',map("method='$_'",@methods)).")" if (@methods);

	(my $rv, my $sth) = dbUpdate($dbh,{WHAT => $ctbl, SET => 'valid=1, touched=CURRENT_TIMESTAMP',
		WHERE => "tbl='$table' and objectid=$id $methodq"}); 
	$sth->finish();
}

sub setvalidflag_off {
	my $table = shift;
	my $id = shift;
	my @methods = @_;

	my $ctbl = getConfig('cache_tbl');
 
	my $methodq = '';
	$methodq = " and (".join(' or ',map("method='$_'",@methods)).")" if (@methods);
	
	(my $rv, my $sth) = dbUpdate($dbh,{WHAT => $ctbl, SET => 'valid=0, touched=CURRENT_TIMESTAMP',
		 WHERE => "tbl='$table' and objectid=$id $methodq"}	); 
	$sth->finish();
}
 
# deletecacheflags - useful for removing cache flags for removed entries.
#
sub deletecacheflags {
	my $table = shift;
	my $id = shift;
	my @methods = @_;
 
	my $ctbl = getConfig('cache_tbl');

	my $methodq = '';
	$methodq = " and (".join(' or ',map("method='$_'",@methods)).")" if (@methods);
	
	my ($rv,$sth) = dbDelete($dbh,{FROM=>$ctbl,WHERE=>"objectid=$id and tbl='$table' $methodq"});
	$sth->finish();
}

# getcacheflags - also makes new entry if there isn't one
#
sub getcacheflags {
	my $table = shift;
	my $id = shift;
	my $method = shift;
	
	my $row;

	my $ctbl = getConfig('cache_tbl');

	my ($rv,$sth) = dbSelect($dbh,{WHAT=>'valid,build',FROM=>$ctbl,
					 WHERE=>"tbl='$table' and objectid=$id and method='$method'"});
	$row = $sth->fetchrow_hashref();
	$sth->finish();
	
	# if we got back nothing, create a new cache entry for the method and object
	#
	if (not defined $row->{valid}) {
		($rv,$sth) = dbInsert($dbh,{INTO=>$ctbl,COLS=>'tbl,objectid,method,touched',
						VALUES=>"'$table',$id,'$method',CURRENT_TIMESTAMP"});
	$sth->finish();
		return (0,0);
	}
	
	# otherwise return cache values for existing entry
	#
	return ($row->{valid},$row->{build});
}
 
1;
