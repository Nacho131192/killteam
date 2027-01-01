"""De la ficha de cada agente a su miniatura: linaje, postura, armas, cabeza y lo que carga a la espalda.

Nada de esto toca las reglas. Cada linaje es un diseño propio; los nombres de agentes salen de los datos de la app.
Dentro de un comando no puede haber dos siluetas con la misma receta: lo garantiza `diferenciar` y lo comprueba la auditoría.
"""
import re
import unicodedata

plano = lambda s: ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if unicodedata.category(c) != 'Mn')

# Pintura de cada comando: placa, tela, piel, pelo, carne y luz. El tono de bando (hombreras, telas de gala, franjas) lo pone la web.
P = lambda placa, tela, luz, piel='#b98a66', pelo='#3b2a1c', carne='#8d5a4e', cuero='#4a3422', metal='#7f868d', oro='#b08a45': dict(placa=placa, tela=tela, luz=luz, piel=piel, pelo=pelo, carne=carne, cuero=cuero, metal=metal, oro=oro)
EQUIPOS = {
    'angels-of-death': dict(c='servo', p=P('#2b5791', '#2a2f3c', '#ff3a28', carne='#8c1d22', oro='#b8934a'), emb='ala', hombro='emblema'),
    'deathwatch': dict(c='servo', p=P('#26282c', '#1d1f24', '#ff3a2a'), emb='craneo', hombro='craneo'),
    'legionaries': dict(c='servo', p=P('#3a1414', '#2b1c1a', '#ff7a2a', oro='#9c7433'), emb='estrella', hombro='puas', casco='servo_caos', icono=True),
    'murderwing': dict(c='servo', p=P('#5a1722', '#2a1718', '#ffb030'), emb='estrella', hombro='puas', casco='servo_caos', todos='salto', icono=True),
    'nemesis-claw': dict(c='servo', p=P('#1d2a52', '#241c2c', '#ff3030', metal='#9098a6'), emb='craneo', hombro='craneo', casco='servo_alas', icono=True),
    'warpcoven': dict(c='servo', p=P('#1f5f86', '#2c3c66', '#5fe0ff', piel='#7c8fb0', pelo='#3b5a8c'), emb='llama', hombro='franja', casco='servo_rubrica', icono=True),
    'legion-of-the-damned': dict(c='servo', p=P('#17171a', '#251713', '#ff8a1e'), emb='llama', hombro='craneo', casco='calavera_llamas'),
    'phobos-strike-team': dict(c='servo', p=P('#45543a', '#2f3528', '#ff5030'), emb='ala', hombro='lisa', ligera=True),
    'wolf-scouts': dict(c='servo', p=P('#77879a', '#4a4038', '#ffd060', pelo='#8a6a42'), emb='craneo', hombro='lisa', ligera=True, pieles=True),
    'plague-marines': dict(c='plaga', p=P('#6d7340', '#4a4a2c', '#c8f04a', carne='#8f9a5a', piel='#8f9a5a', metal='#6b6250', oro='#8a6a34'), emb='moscas', hombro='bulbos', icono=True),
    'gellerpox-infected': dict(c='mutante', p=P('#6a5a3a', '#4b4630', '#c6e84a', carne='#a07a62', piel='#a88670', metal='#6b5a48'), emb='moscas'),
    'death-korps': dict(c='soldado', p=P('#5a5f52', '#4a4a44', '#ffc060'), emb='craneo', gaban=True, mascara=True),
    'kasrkin': dict(c='soldado', p=P('#6a6146', '#4b4a36', '#70d0ff'), emb='ala', casco='cerrado', grueso=True),
    'tempestus-aquilons': dict(c='soldado', p=P('#3f4a3c', '#2d2f2c', '#58e070'), emb='ala', casco='cerrado', grueso=True, todos='salto'),
    'imperial-navy-breachers': dict(c='soldado', p=P('#3a4a5c', '#3a3228', '#ffb040'), emb='ala', casco='cerrado', grueso=True),
    'exaction-squad': dict(c='soldado', p=P('#1f2530', '#20222a', '#ff4030'), emb='ala', grueso=True, visor=True),
    'scout-squad': dict(c='soldado', p=P('#2f5a8a', '#5a5240', '#ffb050'), emb='ala', grueso=True, caras=True),
    'spectre-squad': dict(c='soldado', p=P('#3c4046', '#33363c', '#78e0a0'), emb='craneo', capas=True),
    'blooded': dict(c='soldado', p=P('#5b2620', '#4a3a2c', '#ff8a2a'), emb='estrella', mascara=True, icono=True),
    'brood-brothers': dict(c='soldado', p=P('#57435f', '#4c4440', '#ffd24a', carne='#a98aa8', piel='#b79ab4'), emb='gema', progenie=True),
    'wyrmblade': dict(c='soldado', p=P('#6a3f6a', '#5a4a3a', '#ffe060', carne='#a98aa8', piel='#b79ab4'), emb='gema', progenie=True),
    'elucidian-starstriders': dict(c='soldado', p=P('#8a6a2e', '#2c3a52', '#70d8ff'), emb='rueda', caras=True),
    'ratlings': dict(c='soldado', p=P('#57603c', '#5c4c34', '#ffc060', pelo='#6b4424'), emb='ala', caras=True, k=0.66),
    'inquisitorial-agents': dict(c='soldado', p=P('#54231f', '#35302c', '#ff5038'), emb='craneo', caras=True),
    'hunter-clade': dict(c='soldado', p=P('#7a3326', '#7c2a20', '#58d8ff'), emb='rueda', toga=True, forja=True),
    'battleclade': dict(c='soldado', p=P('#6b3a2c', '#7c2a20', '#58d8ff', piel='#9a8a80'), emb='rueda', forja=True),
    'pathfinders': dict(c='soldado', p=P('#a06a3a', '#3c3a36', '#60e8ff'), emb='circulo', casco='casta'),
    'celestian-insidiants': dict(c='monja', p=P('#2c2c34', '#6a1a1c', '#ffcf60', pelo='#e8e2d6'), emb='llama'),
    'novitiates': dict(c='monja', p=P('#b9b3a4', '#3a3f58', '#ffcf60', pelo='#4a2c1c'), emb='llama'),
    'sanctifiers': dict(c='manto', p=P('#7a5a30', '#8a2c20', '#ffb040'), emb='llama'),
    'chaos-cult': dict(c='manto', p=P('#6a4a2c', '#4a1c20', '#ff6a2a', carne='#9a6a60'), emb='estrella', icono=True),
    'goremongers': dict(c='barbaro', p=P('#7c1a16', '#3a201c', '#ff5a20', piel='#a05a48'), emb='estrella', icono=True),
    'blades-of-khaine': dict(c='agil', p=P('#2f7f8c', '#d8d2c0', '#70ffe0'), emb='gema'),
    'corsair-voidscarred': dict(c='agil', p=P('#3a5a4e', '#6a4a34', '#70ffd0'), emb='gema', gaban=True, caras=True),
    'hand-of-the-archon': dict(c='agil', p=P('#1f2230', '#34203c', '#9a60ff', piel='#c9b8b0', pelo='#1a1420'), emb='gema', puas=True),
    'mandrakes': dict(c='sombra', p=P('#1a1a22', '#1a1824', '#58f0d0', piel='#3a3a48', pelo='#c8c8d8', carne='#3a3a48'), emb='gema'),
    'void-dancer-troupe': dict(c='agil', p=P('#a8387a', '#2a4a8a', '#ffe060', pelo='#d84a9a'), emb='gema', arlequin=True),
    'kommandos': dict(c='orko', p=P('#4a5a34', '#4c4a38', '#ffb040', piel='#5f8f3c', pelo='#2a2a24'), emb='dientes'),
    'nobz-mob': dict(c='orko', p=P('#a07a22', '#4a3a2c', '#ffb040', piel='#56883a', pelo='#2a2a24'), emb='dientes', armado=2),
    'wrecka-krew': dict(c='orko', p=P('#8a3a20', '#4a4034', '#ffb040', piel='#5f8f3c', pelo='#2a2a24'), emb='dientes'),
    'fellgor-ravagers': dict(c='cabrio', p=P('#5a3a30', '#4c3628', '#ff7030', piel='#8a6a54', pelo='#5a4230'), emb='estrella', icono=True),
    'farstalker-kinband': dict(c='ave', p=P('#6a5a3c', '#6a5238', '#70e0ff', piel='#8a8f6a', pelo='#5a4a38'), emb='circulo'),
    'hearthkyn-salvagers': dict(c='enano', p=P('#5a6f86', '#3c3a36', '#50e0ff', pelo='#a0562a'), emb='rueda'),
    'hernkyn-yaegirs': dict(c='enano', p=P('#7a6a4c', '#5c4430', '#ffb050', pelo='#7a3f20'), emb='rueda', gaban=True),
    'hierotek-circle': dict(c='necro', p=P('#4f5f5c', '#1c2222', '#4dff8a', metal='#8f989a', oro='#b89a50'), emb='gema'),
    'canoptek-circle': dict(c='necro', p=P('#3e4a4c', '#1c2222', '#4dff8a', metal='#8a9294', oro='#a88a48'), emb='gema'),
    'raveners': dict(c='serpiente', p=P('#5a2c5c', '#3a2430', '#c8ff5a', carne='#c9a49a', piel='#c9a49a'), emb='gema'),
    'vespid-stingwings': dict(c='insecto', p=P('#3a5f7a', '#4a3a2c', '#ffd040', carne='#6a4a5a', piel='#4f6a78'), emb='circulo'),
    'xv26-stealth-battlesuits': dict(c='traje', p=P('#8c8f86', '#2c2e30', '#60f0ff'), emb='circulo'),
    'exodite-dragon-masters': dict(c='jinete', p=P('#3f6b52', '#6a4f30', '#8affc0', piel='#5f7a4a', pelo='#c9a860'), emb='gema'),
}

# Arma de la ficha → modelo de la armería. Gana la primera que encaje.
FUEGO = [
    (r'rotativ|ametrallador segador|repetidor|ametralladora(?! pesada)|dakkatrall|destripador', 'rotativo'),
    (r'lanzamisiles', 'misiles'), (r'kobete', 'kobetes'), (r'bateria', 'kobetes'),
    (r'lanzallamas pesado|regurgitador|kemakema', 'lanzallamas'), (r'pistolas? (lanzallamas|de llamas)', 'pistola_fuego'), (r'lanzallamas|achicharrador|incinerador(?! de)|brasero', 'lanzallamas'),
    (r'(pistolas?|piztola) (de plasma|de iones)', 'pistola_plasma'), (r'plasma(?! arrojadizo)|ionico|calivere?|caliver', 'plasma'),
    (r'pistola fundidora|bomba de fusion', 'pistola_plasma'), (r'fusion|fundidor|cortadora|desgarrador|blaster fundidor|lanza mca|laser de mineria', 'fusion'),
    (r'lanzagranadas|lanzarredes|mortero|trabuco|frag$', 'lanzagranadas'),
    (r'(canon|ametralladora|bolter|lanza oscura|arcabuz|frenatanques).*(pesad|frag|sismico|espectral|shuriken|aullador|oscura|cosechaalmas|transuranico|infernus|cristalino|de fusion|de plasma)|bolter pesado|lanza oscura|arcabuz|frenatanques|desollador|fusil lineal|haz de plasma', 'pesado'),
    (r'francotirador|telescopic|rifle largo|rifle de caza|explorador|bobina|acelerador de|mirilla$|ojo preciso|verdugo|sinaptico|sanctus|batalla', 'francotirador'),
    (r'gauss|tesla|escalpelo|segador|aislador', 'gauss'), (r'lanzaestacas', 'ballesta'), (r'arco', 'arco'),
    (r'pistola shuriken|neurodisruptor|pistola cristalina|pistola aguijon|pistola blaster|agujas', 'pistola'), (r'shuriken|catapulta', 'shuriken'),
    (r'cristalin|blaster$|blaster ', 'cristal'), (r'neutron', 'cristal'),
    (r'induccion|iones|neutrones|rifle acelerador', 'induccion'),
    (r'akribillador|dakka', 'dakka'), (r'piztola', 'piztola'),
    (r'pistola|pistolon|revolver|rebolter|piztola', 'pistolon'),
    (r'escopeta', 'escopeta'), (r'carabina', 'carabina'), (r'bolter', 'bolter'), (r'rifle|fusil|solar', 'rifle'),
]
FILO = [
    (r'puno (de energia|sierra|biomico|bionico|mutante)|guantelete|garraz? d|kiebranud|nudillos', 'puno_energia'), (r'garras? relampago|filoarmas|aullador|cortapieles|desollar|escultores|garra (daemonica|mutante)|cuchillas (triples|de)', 'garras'),
    (r'eviscerador|puño sierra', 'eviscerador'), (r'hacha sierra|archa sierra', 'hacha_sierra'), (r'sierra', 'sierra'),
    (r'martillo|partebokaz|aplasta|palokabum', 'martillo'), (r'pinza|servogarra|garra (servo|aug|escalpelo)', 'tenaza'), (r'mayal', 'mayal'), (r'latigo|agonizador', 'latigo'),
    (r'maza|garrote|pinchapena|porra|mazo|culata conm|ariete', 'maza'),
    (r'espadon|ejecutora|verdugo|sable mordedor|gran rebanadora|kacho', 'espadon'), (r'gran hacha|hacha pesada|cortacraneos', 'hacha_grande'), (r'hacha|pala|rebanadora|cuchilla$|machete', 'hacha'),
    (r'archa|guja|arma de asta|picos|clavacarnes', 'archa'), (r'lanza|baston estoque', 'lanza'), (r'baculo|baston|vara|tembloarcha|arcano', 'baculo'),
    (r'triskelion', 'triskelion'), (r'espadas? (implacable|ritual)|khopesh|filo|sable|espadas|locus|duelista|caricia|trémulo|tremulo', 'sable'), (r'armas? de (energia|plasma)|espada', 'espada'),
    (r'cuchillo|daga|bayoneta|kuchill', 'cuchillo'), (r'garras|apendices|mutaciones|zarpa|colmillos|manos', 'zarpa'),
]
DOS_MANOS = {'rifle', 'bolter', 'carabina', 'francotirador', 'escopeta', 'plasma', 'fusion', 'lanzallamas', 'lanzagranadas', 'pesado', 'rotativo', 'misiles', 'shuriken', 'cristal', 'gauss', 'induccion', 'dakka', 'kobetes', 'ballesta', 'arco'}
GRANDES = {'espadon', 'hacha_grande', 'eviscerador', 'hacha_sierra', 'martillo', 'archa'}


def elige(tabla, n):
    n = plano(n)
    for r, a in tabla:
        if re.search(plano(r), n):
            # Una pistola nunca se vuelve arma de dos manos por llevar «pesada» en el nombre.
            return 'pistolon' if tabla is FUEGO and a in DOS_MANOS and re.match(r'(pistol|piztola|revolver|rebolver|rebolter)', n) else a


def armas(a):
    ds = [x for x in a['armas'] if x['tipo'].startswith('d')]
    cs = [x for x in a['armas'] if not x['tipo'].startswith('d')]
    fs = [elige(FUEGO, x['nombre']) for x in ds]
    larga = next((f for f in fs if f in DOS_MANOS), None)
    corta = next((f for f in fs if f and f not in DOS_MANOS), None)
    filo = next((f for f in (elige(FILO, x['nombre']) for x in cs) if f and f != 'cuchillo'), None) or next((f for f in (elige(FILO, x['nombre']) for x in cs) if f), None)
    return larga, corta, filo


def receta(eq, a):
    E = EQUIPOS[eq]
    n, of, cz = plano(a['nombre']), a['atributo'], a['cabeza']
    larga, corta, filo = armas(a)
    par = lambda d: any(x['tipo'].startswith('d') == d and re.search(r'doble|gemela|triples|garraz|garras relamp|revolveres|pistolas', plano(x['nombre'])) for x in a['armas'])
    doble, dosp = par(False), par(True)
    R = dict(equipo=eq, agente=a['id'], c=E['c'], emb=E['emb'], oficio=of, peana=a['peana'], k=E.get('k', 1.0), espalda=None, capa=None, rodilla=False, d=None, i=None, heroe=of == 'mando', extra=[], hombro=E.get('hombro', 'lisa'), E={k: v for k, v in E.items() if k != 'p'})
    # Criaturas y máquinas con cuerpo propio.
    especial = [
        (r'garrapato', 'garrapato', 'bomba'), (r'^dron de combate|^dron de vigil', 'dron', 'combate'), (r'^dron de reconoc', 'dron', 'pesado'), (r'^dron de defensa', 'dron', 'escudo'), (r'^dron telem', 'dron', 'telemetro'),
        (r'^dron acelerador', 'dron', 'acelerador'), (r'^dron antigrav', 'dron', 'gravedad'), (r'^dron\b', 'dron', 'sensor'), (r'servocentinela', 'centinela', ''), (r'g\.a\.t\.o', 'felino', ''), (r'espectrocraneo', 'servocraneo', 'craneo'), (r'bibliocraneo', 'servocraneo', 'libro'),
        (r'vocobaliza', 'servocraneo', 'baliza'), (r'querubin', 'servocraneo', 'querubin'), (r'trepatumbas', 'aracnido', 'trepa'), (r'acelerador macrocito', 'aracnido', 'rayo'), (r'reanimador macrocito', 'aracnido', 'medico'), (r'combatiente macrocito', 'aracnido', 'armado'),
        (r'acelerador plasmacita', 'aracnido', 'chispa'), (r'reanimador plasmacita', 'aracnido', 'medico'), (r'patriarca', 'patriarca', ''), (r'canido', 'cuadrupedo', 'perro'), (r'cibermastin', 'cuadrupedo', 'mecanico'), (r'mastin de guerra', 'cuadrupedo', 'kroot'), (r'chucho', 'cuadrupedo', 'perro'), (r'lobo fenr', 'cuadrupedo', 'lobo'), (r'dracolita', 'cuadrupedo', 'draco'),
        (r'ferronurglete', 'bicho', 'engendro'), (r'maldipulga', 'bicho', 'pulga'), (r'enjambre cegador', 'bicho', 'enjambre'), (r'plagusano', 'bicho', 'gusano'), (r'familiar psiquico', 'bicho', 'engendro'),
    ]
    for r, c, t in especial:
        if re.search(r, n):
            R.update(c=c, tipo=t, heroe=c in ('patriarca',))
            return R
    if E['c'] == 'serpiente':
        R.update(tipo=of)
        return R
    if re.search(r'ogrete|torogrete', n): R['c'] = 'ogro'
    if re.search(r'kanijo', n): R.update(c='orko', k=0.56, kanijo=True)
    if re.search(r'tzaangor', n): R['c'] = 'cabrio'
    if re.search(r'tormento|engendro abot|aullacarnes|zancaterror|vulgrar', n): R['c'] = 'mutante'
    elif R['c'] == 'mutante': R['c'] = 'barbaro'
    if re.search(r'hermana del silencio', n): R['c'] = 'monja'
    if re.search(r'sicariano', n): R.update(c='necro', sicario=True, k=1.05)
    if re.search(r'locus|zarpa sanctus|francotirador sanctus|kelermorfo|magus|primus', n): R['c'] = 'manto' if 'magus' in n else 'agil'
    if re.search(r'culto de la muerte', n): R['c'] = 'agil'
    if re.search(r'demagogo|iconarca|brujo mental|mistico|arcanosorcista|autosabio|tecnoarqueologo|hechicero', n) and R['c'] not in ('servo',): R['c'] = 'manto'
    if re.search(r'mutante del caos|devoto|filo bendecido|conflagrador|asesino', n) and R['c'] == 'manto': R['c'] = 'barbaro'
    if R['c'] == 'necro' and not R.get('sicario') and a['peana'] >= 40: R['tecno'] = True

    # Armas y postura.
    if dosp and corta and not larga and not doble:
        R.update(d=corta, i=corta, pose='pistolas')
    elif larga and of not in ('hoja', 'garra', 'escudo') or (larga and not filo):
        R['d'] = larga
        R['pose'] = {'pesado': 'cadera', 'rotativo': 'cadera', 'misiles': 'hombro', 'kobetes': 'hombro', 'francotirador': 'apunta', 'arco': 'apunta', 'ballesta': 'apunta'}.get(larga, 'porte')
        if of in ('fusil', 'ojo') and R['pose'] == 'porte': R['pose'] = 'apunta'
        if of in ('fuego', 'bomba') and larga in ('plasma', 'fusion', 'lanzallamas'): R['pose'] = 'cadera'
        R['rodilla'] = of == 'mira' and R['c'] not in ('servo', 'orko', 'plaga')
    elif doble and filo and not corta or (doble and filo in ('garras', 'puno_energia', 'sable', 'sierra', 'espada', 'hacha')):
        R.update(d=filo, i=filo, pose='gemelas')
    elif corta and dosp:
        R.update(d=corta, i=corta, pose='pistolas')
    elif filo in GRANDES:
        R.update(d=filo, pose='verdugo' if of in ('hoja', 'garra') else 'dosmanos')
    elif filo == 'baculo' or of == 'arcano' and filo:
        R.update(d=filo if filo != 'zarpa' else 'baculo', i=corta or 'orbe', pose='ofrenda' if of == 'arcano' else 'planta')
    elif filo:
        R.update(d=filo, i=corta, pose='asalto' if corta else 'duelo')
        if of == 'mando': R['pose'] = 'duelo' if corta else 'alza'
    elif corta:
        R.update(d=corta, pose='pistolas', i=None)
    else:
        R.update(d='zarpa', i='zarpa', pose='zarpazo')
    if of == 'mando':
        # Quien manda lleva su mejor hoja y una pistola, y se planta distinto de todos.
        if filo and R['d'] in DOS_MANOS and filo not in GRANDES and filo not in ('zarpa', 'cuchillo'): R.update(d=filo, i=corta or 'pistolon', pose='duelo')
        elif R['d'] in DOS_MANOS: R['pose'] = 'porte'
        R['capa'] = 'mando'
    if re.search(r'escudo|praesidium|paves', ' '.join(plano(x['nombre']) for x in a['armas'])):
        R.update(d=(filo if filo not in GRANDES and filo not in DOS_MANOS else 'maza') if not (larga and not filo) else 'pistolon', i='paves' if R['c'] == 'ogro' else 'escudo' if R['c'] in ('servo', 'monja') else 'escudo_asalto' if R['c'] == 'soldado' else 'rodela', pose='guardia', rodilla=False)
    elif of == 'escudo' and R['c'] in ('soldado', 'orko', 'agil', 'enano', 'manto') and not larga:
        R.update(i='rodela' if R['c'] == 'orko' else 'escudo_asalto', pose='guardia')
    # El oficio se lee en la espalda y en la mano izquierda.
    sv = R['c'] in ('servo', 'plaga')
    if of == 'voz': R['espalda'] = 'radio'
    elif of == 'medico':
        R['espalda'] = 'medico'
        if R['d'] not in DOS_MANOS and not R['i']: R['i'] = 'jeringa'
    elif of == 'estandarte': R['espalda'] = 'icono' if E.get('icono') else 'estandarte'
    elif of == 'engranaje': R['espalda'] = 'servobrazos'
    elif of == 'bomba':
        R['espalda'] = 'municion' if R['d'] in DOS_MANOS else 'cohetes'
        if R['d'] not in DOS_MANOS and not R['i']: R['i'] = 'bomba' if R['c'] != 'servo' else 'granada'
        elif re.search(r'zapador|granadero|dinamitero|demolic', n) and R['d'] in DOS_MANOS and not re.search(r'lanzagr', n): R.update(d='bomba', i='pistolon', pose='trabajo')
    elif of == 'fuego': R['espalda'] = 'tanques' if R['d'] in ('lanzallamas', 'pistola_fuego', 'plasma', 'fusion') else 'municion'
    elif of == 'mira': R['capa'] = 'caza'
    elif of == 'ojo':
        R['espalda'] = None if sv else 'macuto'
        if R['d'] not in DOS_MANOS: R['i'] = R['i'] or 'auspex'
        else: R['extra'].append('auspex')
    elif of == 'arcano': R['espalda'] = 'aureola' if R['c'] in ('monja', 'manto', 'servo') else None
    elif of == 'garra' and R['c'] in ('cabrio', 'barbaro'): R['espalda'] = 'craneos'
    elif of == 'fusil' and R['c'] in ('soldado',): R['espalda'] = 'macuto'
    if R['d'] == 'arco': R['espalda'] = 'carcaj'
    if E.get('todos') and R['espalda'] is None: R['espalda'] = E['todos']
    if E.get('todos') == 'salto' and of in ('mando', 'hoja', 'garra', 'escudo', 'mira'): R['espalda'] = 'salto'
    if E.get('capas') and not R['capa'] and of in ('ojo', 'voz', 'medico'): R['capa'] = 'caza'
    if re.search(r'con propulsor de salto', n): R['espalda'] = 'salto'
    if re.search(r'perseguidora|acechadora|buscabrujas', n): R['capa'] = 'caza'
    if eq == 'warpcoven' and 'hechicero' in n: R.update({'ojo': dict(i='libro', espalda=None, capa='mando'), 'fuego': dict(i='orbe', espalda='craneos')}.get(of, {}))
    if E.get('ligera') and of == 'ojo': R['espalda'] = 'macuto'
    # Cabeza.
    c = R['c']
    if c in ('servo', 'plaga'):
        base = E.get('casco', 'servo')
        h = {'cresta': 'servo_cresta', 'capucha': 'capucha_sombra', 'yelmo': base, 'casco': 'servo', 'mascara': base if base != 'servo' else 'servo_liso', 'bestia': 'lobo' if eq == 'legionaries' else 'servo_caos'}.get(cz, base)
        if c == 'plaga': h = {'capucha': 'capucha_sombra', 'mascara': 'plaga_lisa'}.get(cz, 'plaga')
        if eq == 'legion-of-the-damned': h = 'calavera_llamas'
        if eq == 'warpcoven': h = 'servo_rubrica'
        if eq == 'wolf-scouts': h = {'mando': 'cara_melena', 'medico': 'cara_barba', 'mira': 'servo', 'fuego': 'servo_liso', 'bomba': 'cara_cresta', 'arcano': 'capucha_cara', 'hoja': 'cara_barba'}.get(of, 'servo')
        if of == 'mando' and eq in ('angels-of-death', 'phobos-strike-team', 'deathwatch'): h = {'cresta': 'cara_corto', 'yelmo': 'servo_cresta', 'casco': 'servo_laurel'}.get(cz, 'servo_laurel')
        if eq == 'phobos-strike-team' and cz == 'yelmo' and of != 'mando': h = 'cerrado'
    elif c == 'orko': h = {'bestia': 'orko', 'cresta': 'orko_cresta', 'mascara': 'orko_quijada', 'casco': 'orko_gafas', 'yelmo': 'orko_chapa', 'capucha': 'orko_capucha'}.get(cz, 'orko')
    elif c == 'ogro': h = 'ogrete_casco' if cz == 'yelmo' else 'ogrete'
    elif c == 'cabrio': h = ('ave' if 'tzaangor' in n else {'bestia': 'cabra_rectos', 'capucha': 'cabra_rectos', 'mascara': 'cabra_mascara'}.get(cz, 'cabra')) if 'cuernoferreo' not in n else 'cabra_anchos'
    elif c == 'ave': h = 'ave_capucha' if cz == 'capucha' else 'ave'
    elif c == 'enano': h = {'yelmo': 'enano', 'casco': 'enano_visor', 'mascara': 'cerrado', 'capucha': 'capucha_barba', 'cresta': 'cara_barba'}.get(cz, 'enano')
    elif c == 'necro': h = {'mando': 'necron_nemes', 'voz': 'necron_ojo', 'engranaje': 'necron_disco', 'arcano': 'necron_cresta', 'mira': 'necron_ojo', 'estandarte': 'necron_cresta'}.get(of, 'necron') if not R.get('sicario') else {'mando': 'necron_cresta', 'voz': 'necron_cresta', 'hoja': 'automata', 'garra': 'necron_ojo'}.get(of, 'automata')
    elif c == 'traje': h = 'casta'
    elif c == 'insecto': h = 'capucha_sombra' if cz == 'capucha' else 'insecto'
    elif c == 'jinete': h = {'yelmo': 'elfo_cuernos', 'capucha': 'capucha_cara', 'cresta': 'elfo_melena'}.get(cz, 'elfo')
    elif c in ('agil', 'sombra'):
        h = {'cresta': 'elfo', 'yelmo': 'elfo_pinzas', 'mascara': 'elfo_melena', 'casco': 'elfo_aletas', 'capucha': 'capucha_mascara'}.get(cz, 'elfo')
        if E.get('arlequin'): h = {'capucha': 'capucha_arlequin', 'cresta': 'arlequin'}.get(cz, 'arlequin' if of != 'fusil' else 'calavera')
        elif E.get('puas'): h = {'cresta': 'elfo_cuernos', 'mascara': 'cara_largo'}.get(cz, h)
        elif E.get('caras'): h = {'mando': 'elfo', 'fuego': 'elfo_aletas', 'bomba': 'elfo_cuernos', 'hoja': 'cara_cresta', 'fusil': 'cara_largo'}.get(of, h)
        if c == 'sombra': h = {'mando': 'calavera_llamas', 'garra': 'cara_largo', 'voz': 'calavera', 'arcano': 'capucha_sombra', 'fuego': 'capucha_sombra', 'hoja': 'cara_largo'}.get(of, 'capucha_sombra')
        if E.get('progenie'): h = {'capucha': 'capucha_mascara', 'enjambre': 'quitina'}.get(cz, 'progenie')
    elif c == 'mutante': h = {'bestia': 'quitina'}.get(cz, 'plaga')
    elif c == 'barbaro': h = {'yelmo': 'cabra_casco' if eq == 'goremongers' else 'gran_yelmo', 'capucha': 'capucha_sombra', 'mascara': 'calavera' if eq == 'goremongers' else 'militar', 'bestia': 'quitina', 'enjambre': 'quitina'}.get(cz, 'cara_cresta')
    elif c == 'monja': h = {'yelmo': 'gran_yelmo', 'capucha': 'capucha_cara', 'mascara': 'servo_liso', 'cresta': 'cara_cresta'}.get(cz, 'cara_largo')
    elif c == 'manto': h = {'mascara': 'capucha_mascara', 'cresta': 'cara_halo', 'capucha': 'capucha_cara' if eq == 'sanctifiers' else 'capucha_sombra', 'casco': 'militar', 'yelmo': 'gran_yelmo', 'bestia': 'quitina'}.get(cz, 'capucha_cara')
    else:
        base = E.get('casco') or ('militar' if E.get('mascara') else 'militar_visor' if E.get('visor') else 'militar_gafas')
        h = {'casco': base, 'mascara': 'militar' if not E.get('casco') else 'militar', 'yelmo': 'cerrado', 'capucha': 'capucha_mascara', 'cresta': 'cara_cresta', 'bestia': 'cara_barba', 'automata': 'automata'}.get(cz, base)
        if E.get('caras') and cz == 'casco': h = {'mando': 'cara_corto', 'mira': 'militar_gafas', 'voz': 'cerrado', 'fusil': 'militar_gafas', 'bomba': 'cara_cresta', 'escudo': 'cara_barba', 'arcano': 'cara_largo'}.get(of, 'militar_gafas')
        if E.get('progenie'): h = {'casco': 'militar_progenie', 'capucha': 'capucha_mascara', 'cresta': 'progenie', 'yelmo': 'cerrado', 'mascara': 'militar'}.get(cz, 'progenie')
        if E.get('forja'): h = {'capucha': 'capucha_optica', 'casco': 'militar', 'mascara': 'automata_antena', 'automata': 'automata'}.get(cz, 'automata')
        if E.get('casco') == 'casta': h = 'casta'
        if of == 'mando' and eq in ('death-korps', 'kasrkin', 'spectre-squad', 'exaction-squad', 'blooded', 'brood-brothers'): h = {'blooded': 'militar_penacho', 'brood-brothers': 'progenie_gorra', 'exaction-squad': 'cara_corto'}.get(eq, 'cara_gorra')
    # Cuando medio comando comparte cabeza en la ficha, el oficio la distingue.
    if c == 'orko' and cz == 'bestia': h = {'mando': 'orko_cresta', 'estandarte': 'orko_chapa', 'fusil': 'orko_gafas', 'hoja': 'orko_quijada', 'escudo': 'orko_chapa', 'fuego': 'orko_gafas', 'mira': 'orko_capucha'}.get(of, 'orko')
    if h == 'cabra': h = {'hoja': 'cabra_rectos', 'escudo': 'cabra_anchos', 'estandarte': 'cabra_rectos', 'voz': 'cabra_anchos'}.get(of, 'cabra')
    if eq == 'novitiates': h = {'hoja': 'cara_largo', 'medico': 'cara_corto', 'garra': 'cara_cresta', 'engranaje': 'automata', 'voz': 'cara_corto', 'escudo': 'cara_halo', 'fusil': 'cara_largo'}.get(of, h)
    if eq == 'angels-of-death' and 'sargento' in a['id']: R['capa'] = None
    from astartes import CASCOS
    R['cabeza'] = CASCOS.get(eq, {}).get(a['id'], h)
    if R['c'] == 'jinete': R['heroe'] = True
    return R


def firma(R):
    """Rasgos que se ven desde arriba. Si dos agentes comparten todos, no se distinguirían."""
    return (R['c'], R.get('tipo'), R.get('pose'), R['d'], R['i'], R['espalda'], R['capa'], R['rodilla'], R.get('cabeza'), tuple(R['extra']))


def diferenciar(rs):
    """Cambia rasgos secundarios hasta que no quedan dos siluetas iguales en el comando."""
    vistas = set()
    for R in rs:
        cambios = [dict(pose='porte'), dict(espalda='macuto'), dict(rodilla=True), dict(capa='caza'), dict(espalda='carcaj'), dict(pose='apunta'), dict(espalda='craneos'), dict(capa='caza', espalda='macuto'), dict(pose='cadera')]
        orig = dict(R)
        k = 0
        while firma(R) in vistas and k < len(cambios):
            c = dict(cambios[k])
            k += 1
            if 'pose' in c and R['d'] not in DOS_MANOS: continue
            if 'rodilla' in c and R['c'] in ('servo', 'plaga', 'orko', 'necro', 'traje'): continue
            R.clear(); R.update(orig); R.update(c)
        vistas.add(firma(R))
    return rs
