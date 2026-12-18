"""Publish the offline CTCS resource and its reproducible source archive."""
import hashlib
import shutil
import zipfile
from pathlib import Path
HERE=Path(__file__).resolve().parent
REPO=HERE.parents[1]
SITE=REPO/'data/examples/christmas-tree-coordinates' if (REPO/'lib/Noosphere/ComputationalResources.pm').is_file() else HERE/'dist'
PUBLIC=('index.html','style.css','christmas-tree-coordinates.jl','reference.csv','LICENSE.txt','.gitattributes')
SOURCES=PUBLIC+('model.js','explorer.js','Project.toml','Manifest.toml','package.json','pnpm-lock.yaml','pnpm-workspace.yaml','COPYING','build.py','build.mjs','README.md','computational-resources.json','test/model.test.mjs','test/runtests.jl','test/viewer.cjs','test/package_test.py')
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def build():
    SITE.mkdir(parents=True,exist_ok=True)
    for name in SOURCES:
        if not (HERE/name).is_file():raise FileNotFoundError(HERE/name)
    for name in PUBLIC:shutil.copyfile(HERE/name,SITE/name)
    provenance=('article = "https://physicslibrary.org/encyclopedia/ChristmasTreeCoordinateSystem.html"\narticle_id = 1656\narticle_version = 2\n'
        'julia_version = "1.10.12"\nreference_generator = "julia --startup-file=no --project=. christmas-tree-coordinates.jl"\n'
        'reference_method = "256-bit BigFloat mapping; rotation matrix times local derivative matrix; independent determinant and tangent angles"\n'
        'browser_method = "Analytic power-law or cylindrical map with linear angular displacement; explicit Cartesian coordinate tangents"\n'
        'rendering = "Three.js 0.180.0 / OrbitControls, D3 7.9.0 linked plots, Lucide 0.468.0 icons; bundled offline"\n'
        'units = "Cartesian distances and H,R0 in metres; internal angles and exported angles in radians; control angles in degrees; rho,p,N dimensionless"\n'
        'scope = "Static idealized axisymmetric envelope; grid twist is relabeling, not mechanical rotation; no botanical, electrical or dynamical model"\n'
        'mapping = "R=R0*(1-z/H)^p or R0; psi=2*pi*N*z/H; r=rho*R; phi=theta+psi; x=r*cos(phi); y=r*sin(phi)"\n'
        'singularities = "Axis angle undefined; tapered apex inverse rho and theta undefined; slope unbounded at apex when p<1; finite chart cannot represent r>0 at collapsed apex"\n'
        'visuals = "Common Cartesian length scale; normalized tangent arrows, actual derivatives in table; sampled surface meshes and interpolated drawing curves; markers equally spaced in height, not arc length"\n'
        'reference_cases = 12\nreference_points = 732\n')
    for name in ('reference.csv','christmas-tree-coordinates.jl','model.js','Manifest.toml','pnpm-lock.yaml'):
        provenance+=f'{name.replace("-","_").replace(".","_")}_sha256 = "{sha(HERE/name)}"\n'
    provenance+=f'viewer_sha256 = "{sha(SITE/"viewer.js")}"\n'
    (SITE/'provenance.toml').write_text(provenance,encoding='ascii',newline='\n')
    with zipfile.ZipFile(SITE/'christmas-tree-coordinates.zip','w',zipfile.ZIP_DEFLATED) as z:
        for name in SOURCES:z.write(HERE/name,name)
        for name in ('viewer.js','THIRD-PARTY.txt','provenance.toml'):z.write(SITE/name,name)
    print(f'Published {SITE}')
if __name__=='__main__':build()
