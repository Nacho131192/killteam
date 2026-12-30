// Catálogo de equipos: solo nombre, familia visual, emblema propio, fecha y enlace al PDF oficial.
import { writeFileSync } from 'node:fs'
const B = 'https://assets.warhammer-community.com/'
const F = `angels-of-death|Ángeles de la Muerte|leal|espada|26/08/2026|spa_26-08_killteam_angels_of_death_online_rules-3bsjic05vq-yhwgfqnmdp.pdf
battleclade|Clado de Batalla|forja|engranaje|26/08/2026|spa_battleclade_online_rules-lggxpac8vd-xirpzjin9z.pdf
blades-of-khaine|Filos de Khaine|arcano|cresta|29/04/2026|spa_29-04_killl_team_team_rules_blades_of_khaine-qsnvs1zdc8-k7uinkxkhv.pdf
blooded|Ungidos|caos|clavos|28/10/2026|spa_28-10_kill_team_team_rules_blooded-hnxxwzt3d4-tphe5rs4oo.pdf
brood-brothers|Hermanos de Progenie|enjambre|mano|02/12/2026|spa_02-12_kill_team_team_rules_brood_brothers-ku8d7kvraa-enctlmp3qb.pdf
canoptek-circle|Círculo Canóptico|necropolis|escarabajo|28/10/2026|spa_28-10_kill_team_team_rules_canoptek_circle-60zfgh42zw-jzsgeieqed.pdf
celestian-insidiants|Insidiadoras Celestes|fe|caliz|02/12/2026|spa_02-12_kt_team_rules_celestian_insidiants-rb66g5agjy-ecmafn5nef.pdf
chaos-cult|Culto del Caos|caos|ojo|02/12/2026|spa_02-12_kt_team_rules_chaos_cult-mivjfvkfob-dl0s6ac13w.pdf
corsair-voidscarred|Corsarios del Vacío|arcano|luna|28/01/2026|spa_28-01_kill_team_team_rules_corsair_voidscarred-b7loikpvmt-polme6u6ra.pdf
death-korps|Korps de la Muerte|leal|pala|29/04/2026|spa_29-04_kill_team_team_rules_death_korps-jwdcpltiws-sdhhz6g0wt.pdf
deathwatch|Vigías de la Muerte|sombra|farol|02/12/2026|spa_02-12_kt_team_rules_deathwatch-rf2bsuqfv5-dmw8unomfq.pdf
elucidian-starstriders|Recorrestrellas Elucidianos|leal|ancla|02/12/2026|spa_02-12_kt_team_rules_elucidian_starstriders-vwdwndosp2-4wui3vazmz.pdf
exaction-squad|Escuadra de Exacción|leal|llave|28/10/2026|spa_28-10_kill_team_team_rules_exaction_squad-txyei8asnp-ixng4i1shk.pdf
exodite-dragon-masters|Señores Dragoneros Exoditas|arcano|serpiente|02/12/2026|spa_02-12_kt_team_rules_exodite_dragon_masters-msjd5sbljv-vqovlmshfn.pdf
farstalker-kinband|Bandaestirpe Acechante|casta|colmillo|22/07/2026|spa_22-07_kill_team_team_rules_farstalker_kinband-i1w9qcai8t-0xmbn11g5n.pdf
fellgor-ravagers|Expoliagores Impíos|caos|cuernos|28/10/2026|spa_28-10_kill_team_team_rules_fellgor_ravagers-k96njjbc0n-d2etvmjn5x.pdf
gellerpox-infected|Infectados Geller|plaga|campana|28/10/2026|spa_28-10_kill_team_team_rules_gellerpox_infected-rizx62spty-kibialpvb4.pdf
goremongers|Siembrasangres|caos|hacha|28/10/2026|spa_28-10_kill_team_team_rules_goremongers-gvt0fc5dd7-rbao9jtxmo.pdf
hand-of-the-archon|Mano del Arconte|sombra|garra|28/10/2026|spa_28-10_kill_team_team_rules_hand_of_the_archon-sruyrejbcf-fsdg7p7plv.pdf
hearthkyn-salvagers|Sucesores Recuperadores|estirpe|yunque|29/04/2026|spa_29-04_kill_team_team_rules_hearthkyn_salvagers-rk5vjffm7l-2noqah11qa.pdf
hernkyn-yaegirs|Yaegirs Hernkyn|estirpe|martillo|02/12/2026|spa_02-12_kill_team_team_rules_hernkyn_yaegirs-3y3ualrono-e1yb3yqqpi.pdf
hierotek-circle|Círculo de Hierotecnólogos|necropolis|obelisco|02/12/2026|spa_02-12_kill_team_team_rules_hierotek_circle-nknvoeofwm-xvcqhbomzu.pdf
hunter-clade|Clado de Caza|forja|rueda|28/10/2026|spa_28-10_kill_team_team_rules_hunter_clade-3qlinc1lnw-x0phhgaiki.pdf
imperial-navy-breachers|Abordadores de la Armada Imperial|leal|ancla|02/12/2026|spa_02-12_kill_team_team_rules_imperial_navy_breachers-7vxris0zba-by5qjrejhp.pdf
inquisitorial-agents|Operativos Inquisitoriales|fe|ojo|02/12/2026|spa_02-12_kt_team_rules_inquisitorial_agents_online_rules-w4rck6d82z-aesqeeysnc.pdf
kasrkin|Kasrkin|leal|torre|29/04/2026|spa_29-04_kt_teamrules_kasrkin-4xm5qp2o5r-vhypsbfldk.pdf
kommandos|Orkomandos|horda|colmillo|17/06/2026|spa_17-06_kill_team_team_rules_kommandos_online_rules-arp511zdgg-39qoimpu2t.pdf
legion-of-the-damned|Legión de los Condenados|fe|antorcha|09/12/2026|spa_09-12_kill_team_team_rules_legion_of_the_damned-cm5jdc138m-8aexcvuvml.pdf
legionaries|Legionarios|caos|corona|28/10/2026|spa_28-10_kill_team_team_rules_legionaries-zxhawisdga-c10mmd9nsj.pdf
mandrakes|Mandrágoras|sombra|luna|02/12/2026|spa_02-12_kill_team_team_rules_mandrakes-e8geokxijp-6daoi2veq9.pdf
murderwing|Ala Asesina|caos|garra|02/12/2026|spa_02-12_kill_team_team_rules_murderwing-iu2lsvcjbx-so1w6u8kma.pdf
nemesis-claw|Garra Némesis|sombra|clavos|28/10/2026|spa_28-10_kill_team_team_rules_nemesis_claw-t7syoywqtc-us7ewqlkf9.pdf
nobz-mob|Peña de Noblez|horda|hacha|09/12/2026|spa_09-12_kill_team_team_rules_nobz_mob-uyryhhc5lk-qdyywdxuy4.pdf
novitiates|Novicias|fe|vela|28/10/2026|spa_28-10_kill_team_team_rules_novitiates-b3cplce66q-nq1e7atjf6.pdf
pathfinders|Rastreadores|casta|ojo|02/12/2026|spa_02-12_kill_team_team_rules_pathfinders-l8thuj9117-icsk7uxy60.pdf
phobos-strike-team|Asaltantes Phobos|leal|farol|28/10/2026|spa_28-10_kill_team_team_rules_phobos_strike_team-kxsf68cavb-cotrmdaw5h.pdf
plague-marines|Marines de Plaga|plaga|polilla|28/10/2026|spa_28-10_kill_team_team_rules_plague_marines-rtw5ubzpot-7tegvf8ni6.pdf
ratlings|Rátidos|leal|llave|02/12/2026|spa_02-12_kill_team_team_rules_ratlings-hblz96wfi8-yosh6ihjvu.pdf
raveners|Mántifex|enjambre|garra|28/10/2026|spa_28-10_kill_team_team_rules_raveners-axkiq9c0in-3jqimdgdpl.pdf
sanctifiers|Santificadores|fe|antorcha|25/02/2026|spa_25-02_kt_teamrules_sanctifiers-1na06t1xyu-9zmdotkjtl.pdf
scout-squad|Escuadra de Exploradores|leal|farol|02/12/2026|spa_02-12_kill_team_team_rules_scout_squad-ywcrh2yxcc-9iucyrhyue.pdf
spectre-squad|Escuadra Espectro|sombra|espada|28/10/2026|spa_28-10_kill_team_team_rules_spectre_squad-w0zkyxbpcm-7wak10dmr2.pdf
tempestus-aquilons|Tempestus Aquilons|leal|espada|26/08/2026|spa_tempestus_aquilons_online_rules-da2ynswoma-nwarwf73hx.pdf
vespid-stingwings|Aguijones Alados Véspid|casta|escarabajo|28/10/2026|spa_28-10_kill_team_team_rules_vespid_stingwings-2vvznx7t8i-dv6hpjusju.pdf
void-dancer-troupe|Bailarines del Vacío|arcano|corona|28/10/2026|spa_28-10_kill_team_team_rules_void-dancer_troupe-seodf2pity-xkyyqnokxc.pdf
warpcoven|Aquelarre Disforme|caos|ojo|02/12/2026|spa_02-12_kill_team_team_rules_warpcoven-rfon15npci-p18gwn4ihp.pdf
wolf-scouts|Exploradores Lobo|leal|colmillo|02/12/2026|spa_02-12_kill_team_team_rules_wolf_scouts-4arhmthaxu-zh77nwehur.pdf
wrecka-krew|Demoledorez|horda|martillo|17/06/2026|spa_17-06_kill_team_team_rules_wrecka_krew_online_rules-7km56fxsly-4ky2wu0u8p.pdf
wyrmblade|Filosierpe|enjambre|serpiente|17/12/2025|spa_17-12_killteam_wyrmblade_online_rules-y3vunl19pa-rwt6ty6504.pdf
xv26-stealth-battlesuits|Exoarmaduras XV26 Sigilo|casta|escudo|28/10/2026|spa_28-10_kill_team_team_rules_xv26_stealth_battlesuits-bokogvsiow-rgr64iyynt.pdf`
const lista = F.split('\n').map((l) => { const [id, nombre, familia, emblema, actualizado, f] = l.split('|'); return { id, nombre, familia, emblema, actualizado, pdf: B + f } })
  .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
writeFileSync(new URL('../src/data/catalogo.json', import.meta.url), JSON.stringify({ schemaVersion: 1, equipos: lista }, null, 2) + '\n')
console.log(lista.length, 'equipos en el catálogo')
