"""Makes tiny fonts that hold only the words of the list of fonts, so each name shows in its own letters before anybody downloads it: python3 samples.py"""
import json, pathlib, subprocess
here = pathlib.Path(__file__).parent
for key, font in json.loads((here / '../resources/fonts.json').read_text()).items():
    for part in ('bengali', 'latin'):
        weight = 600 if 600 in font['weights'] and key == 'baloo-da-2' else 400
        subprocess.run(['pyftsubset', str(here / f'../public/brand-fonts/{key}-{part}-{weight}.woff2'), f"--text={font['name']} আজকের ডেলিভারি ৳২,৪৫০", '--flavor=woff2', '--layout-features=*', f'--output-file={here}/src/design/samples/{key}-{part}.woff2'], check=True)
