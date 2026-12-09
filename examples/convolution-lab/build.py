"""Publish the offline lab and its reproducible source archive."""
import hashlib
import shutil
import zipfile
from pathlib import Path
HERE=Path(__file__).resolve().parent
REPO=HERE.parents[1]
SITE=REPO/'data/examples/convolution-lab' if (REPO/'lib/Noosphere/ComputationalResources.pm').is_file() else HERE/'dist'
PUBLIC=('index.html','style.css','convolution-lab.jl','discrete.csv','continuous.csv','LICENSE.txt','.gitattributes')
SOURCES=PUBLIC+('model.js','explorer.js','Project.toml','Manifest.toml','package.json','pnpm-lock.yaml','pnpm-workspace.yaml','COPYING','build.py','build.mjs','README.md','computational-resources.json','test/model.test.mjs','test/runtests.jl','test/viewer.cjs','test/package_test.py')
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def build():
    SITE.mkdir(parents=True,exist_ok=True)
    for name in SOURCES:
        if not (HERE/name).is_file():raise FileNotFoundError(HERE/name)
    for name in PUBLIC:shutil.copyfile(HERE/name,SITE/name)
    provenance=('julia_version = "1.10.12"\nreference_generator = "julia --startup-file=no --project=. convolution-lab.jl"\n'
        'reference_method = "Exact Rational{BigInt} direct discrete scatter sums; independent 64-node Gauss-Legendre continuous quadrature split at all shape breakpoints"\n'
        'browser_method = "fft.js 4.0.4 zero-padded full linear convolution; ODEX 2.0.4 adaptive integration split at shape breakpoints, tolerances 1e-10"\n'
        'rendering = "D3 7.9.0 Canvas plots and Lucide 0.468.0 icons; all libraries bundled offline"\n'
        'correlation = "Real convention r[n]=sum_k x[k]h[k-n], r(t)=integral x(tau)h(tau-t)dtau"\n'
        'units = "Real dimensionless signals and coordinates; finite sequences are zero-extended; continuous input has compact support"\n'
        'tails = "Gaussian and causal exponential tails are not truncated in the integral; only the drawing windows are finite"\n'
        'midpoints = "8,16,32,64,128 finite cells across input support; every continuous response component includes cell width"\n'
        'normalization = "Unit-area base signal before signed gain; signed zero-area kernel cannot be normalized to unit area"\n'
        'scope = "Illustrative signals, not measurements; LTI interpretation requires zero-state linear time-invariant response"\n'
        'discrete_reference_rows = 102\ncontinuous_reference_rows = 972\n')
    for name in ('discrete.csv','continuous.csv','convolution-lab.jl','model.js','Manifest.toml','pnpm-lock.yaml'):
        provenance+=f'{name.replace("-","_").replace(".","_")}_sha256 = "{sha(HERE/name)}"\n'
    provenance+=f'viewer_sha256 = "{sha(SITE/"viewer.js")}"\n'
    (SITE/'provenance.toml').write_text(provenance,encoding='ascii',newline='\n')
    with zipfile.ZipFile(SITE/'convolution-lab.zip','w',zipfile.ZIP_DEFLATED) as z:
        for name in SOURCES:z.write(HERE/name,name)
        for name in ('viewer.js','THIRD-PARTY.txt','provenance.toml'):z.write(SITE/name,name)
    print(f'Published {SITE}')
if __name__=='__main__':build()
