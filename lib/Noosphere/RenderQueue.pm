package Noosphere::RenderQueue;

use strict;
use warnings;
use File::Basename qw(dirname);
use File::Temp qw(tempfile);
use JSON::PP qw(decode_json encode_json);

sub load_state {
	my ($path) = @_;
	return {} unless -e $path;
	open my $file, '<:raw', $path or die "cannot read $path: $!";
	my $state = decode_json(do { local $/; <$file> });
	die "invalid render retry state in $path\n" unless ref($state) eq 'HASH';
	return $state;
}

sub save_state {
	my ($path, $state) = @_;
	my ($file, $temp) = tempfile('renderall-retries-XXXXXX', DIR => dirname($path), UNLINK => 1);
	binmode $file, ':raw' or die "cannot set binary mode for $temp: $!";
	print {$file} encode_json($state) or die "cannot write $temp: $!";
	close $file or die "cannot close $temp: $!";
	rename $temp, $path or die "cannot replace $path: $!";
}

sub revision {
	my ($row) = @_;
	return join '|', map { $row->{$_} // '' } qw(version modified);
}

sub select_jobs {
	my ($rows, $retries, $now) = @_;
	my (@first_attempts, @retry_jobs);
	my %seen;
	for my $row (@$rows) {
		my $id = $row->{objectid};
		next if $seen{$id}++;
		my $retry = $retries->{$id};
		if ($retry && $retry->{revision} ne revision($row)) {
			delete $retries->{$id};
			$retry = undef;
		}
		next unless $row->{eligible};
		if (!$retry) {
			push @first_attempts, $row;
		} elsif ($retry->{retry_at} <= $now) {
			push @retry_jobs, $row;
		}
	}
	# An entry absent from the invalid set was filled or removed.
	delete $retries->{$_} for grep { !$seen{$_} } keys %$retries;
	return (@first_attempts, @retry_jobs);
}

sub record_failure {
	my ($retries, $id, $row, $now, $base) = @_;
	my $revision = revision($row);
	my $previous = $retries->{$id};
	my $count = $previous && $previous->{revision} eq $revision ? $previous->{failures} + 1 : 1;
	my $cap = $base > 86400 ? $base : 86400;
	my $delay = $base;
	for (my $i = 1; $i < $count && $delay < $cap && $delay; $i++) {
		$delay *= 2;
	}
	$delay = $cap if $delay > $cap;
	return $retries->{$id} = { revision => $revision, failures => $count, retry_at => $now + $delay };
}

1;
