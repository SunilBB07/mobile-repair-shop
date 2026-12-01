from pathlib import Path
for dark in [False,True]:
 bg='#052e26' if dark else '#ecfdf5';fg='#6ee7b7' if dark else '#047857'
 svg=f'''<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128" role="img" aria-labelledby="title"><title id="title">Mobile Repair Shop Manager: phone and wrench</title><rect width="128" height="128" rx="30" fill="{bg}"/><g fill="none" stroke="{fg}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><rect x="31" y="19" width="49" height="90" rx="10"/><path d="M47 30h17M52 97h7"/><path d="M94 43a17 17 0 0 0-20 22L52 87a6 6 0 0 0 9 9l22-22a17 17 0 0 0 20-20L92 65l-10-10z" fill="{bg}"/></g></svg>'''
 Path('docs/images/logo'+('-dark' if dark else '')+'.svg').write_text(svg+'\n')
for file,label in [('demo','▶ Live Demo'),('features','✦ Features'),('setup','↗ Setup Guide'),('screenshots','▣ Screenshots')]:
 Path('docs/images/button-'+file+'.svg').write_text(f'''<svg xmlns="http://www.w3.org/2000/svg" width="168" height="44" role="img" aria-label="{label}"><rect x="1" y="1" width="166" height="42" rx="10" fill="#065f46" stroke="#34d399"/><text x="84" y="28" text-anchor="middle" fill="white" font-family="Arial,sans-serif" font-size="15" font-weight="700">{label}</text></svg>\n''')
for name in ['favicon.svg','icon.svg','icon-maskable.svg']:
 Path('public/'+name).write_text(Path('docs/images/logo.svg').read_text())
p=Path('index.html');s=p.read_text().replace('lang="hi"','lang="en"').replace('Mobile Repair Shop — shop ka repair, billing aur inventory manager','Free, open source repairs, billing, stock and staff management.');s=s.replace('    <title>', '''    <meta property="og:title" content="Mobile Repair Shop Manager" />
    <meta property="og:description" content="Repairs, billing, stock and staff. All from your phone." />
    <meta property="og:type" content="website" />
    <meta property="og:image" content="/og-image.png" />
    <meta name="twitter:card" content="summary_large_image" />
    <title>''');p.write_text(s)
