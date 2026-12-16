"""Build one standalone SRI-pinnable classic script with no asset requests."""
from pathlib import Path
import base64,hashlib
src=Path(__file__).parent/'src'
def data(name):
    return 'data:image/'+('svg+xml' if name.endswith('.svg') else 'webp')+';base64,'+base64.b64encode((src/name).read_bytes()).decode()
art=(src/'atlas.js').read_text().replace('export default','const atlas=')
for name in ['parts.svg','avi-face.webp','koko-face.webp']:
    art+="const "+name.split('.')[0].replace('-','_')+"='"+data(name)+"';\n"
spots='\n'.join(f.read_text() for f in sorted((src/'spots').glob('*.js')))
bundle=(src/'ads.js').read_text().replace('/* ART */',art+(src/'film.js').read_text()+spots)
(src.parent/'ads.js').write_text(bundle)
print("sha384-"+base64.b64encode(hashlib.sha384(bundle.encode()).digest()).decode())
