# Historical Flags & Banners Attribution — Turon Fathi: 1404 (V9.0)

All faction flags and military standards in `src/data/historicalFlags.ts` follow strict historical verification rules. **No AI-generated historical flags or modern national flags are used.**

## Confidence Classification
- **DOCUMENTED FACT**: Directly attested in surviving medieval manuscripts, armorials, or seals contemporary with ~1404.
- **SCHOLARLY RECONSTRUCTION**: Built from documented dynastic symbols (*tamgas*, blazons, coinage, portolan charts) where no intact 1404 cloth flag survives.
- **UNCERTAIN**: No surviving contemporary textile; simplified scholarly marker used solely for military readability.

## Registry & Sources

| Faction | Period | Asset Type | Confidence | Primary Reference / Collection |
|---|---|---|---|---|
| **Timurid Empire** | c. 1370–1405 | Embedded PNG archive | SCHOLARLY RECONSTRUCTION | Three-annulets *tamga* on Timurid coinage (Yuka Kadoi, *Beiträge zur islamischen Kunst und Archäologie*). Note: attributing this directly to the 1375 Catalan Atlas is a modern misconception — BnF *Ms. Espagnol 30* depicts earlier Yuan/Mongol banners. |
| **Ming Dynasty** | c. 1402–1424 | Embedded PNG archive | SCHOLARLY RECONSTRUCTION | *Ming Shilu*, *Wubei Zhi* (1621), and imperial procession scrolls (*Departure Herald*). Uses early Ming dragon / Five-Element traditions, distinct from 17th-century Qing Eight Banners. |
| **Holy Roman Empire** | c. 1400–1410 | Embedded PNG archive | DOCUMENTED FACT | Late-medieval Imperial *Reichsadler* heraldic rolls and charters. |
| **Kingdom of England** | 1399–1405 | Embedded PNG archive | DOCUMENTED FACT | Royal Arms of England under Henry IV (British Library heraldic manuscripts). |
| **Mamluk Sultanate** | 1399–1412 | Embedded PNG archive | SCHOLARLY RECONSTRUCTION | L. A. Mayer, *Saracenic Heraldry*, and Levantine sultanate banner accounts. |
| **Delhi Sultanate** | c. 1394–1413 | Embedded PNG archive | SCHOLARLY RECONSTRUCTION | Catalan Atlas (1375) eastern portolan citations and Tughluq chronicles. |
| **Ottoman Interregnum** | 1402–1404 | Vector SVG reconstruction | UNCERTAIN | Early Ottoman chronicles (*Aşıkpaşazade*, *Neşri*) & Byzantine sources (*Doukas*, *Chalkokondyles*). Reflects early *tugh* horse-tail standards — no standardized crescent flag existed in 1404. |
| **Golden Horde** | c. 1339–1404 | Vector SVG reconstruction | SCHOLARLY RECONSTRUCTION | Angelino Dulcert (1339), Catalan Atlas (1375, BnF *Ms. Espagnol 30*), *Libro del Conoscimiento* (c. 1385), and Jochid coinage *tamgas*. |
| **White Horde (Aq Orda)** | c. 1404 | Vector SVG reconstruction | UNCERTAIN | Regional Jochid clan *tamga* studies; pale bone-ivory standard. |
| **Chagatai / Moghulistan** | c. 1404 | Vector SVG reconstruction | UNCERTAIN | Chagatayid numismatic circular *tamga* motifs. |
| **Kingdom of France** | c. 1376–1404 | Vector SVG reconstruction | DOCUMENTED FACT | *France Moderne* arms (three golden fleurs-de-lis on blue), BnF Armorials. |
| **Republic of Venice** | 1400–1413 | Vector SVG reconstruction | SCHOLARLY RECONSTRUCTION | Museo Correr Venetian crimson-and-gold banner tradition. |
| **Byzantine Empire** | 1391–1425 | Vector SVG reconstruction | DOCUMENTED FACT | *Libro del Conoscimiento* (c. 1385); Palaiologan tetragrammic cross with four *B* firesteels. |
| **Grand Principality of Moscow** | 1389–1425 | Vector SVG reconstruction | UNCERTAIN | Medieval Rus’ chronicle accounts of princely *styag* cross banners. |
| **Kingdom of Poland** | 1386–1434 | Vector SVG reconstruction | SCHOLARLY RECONSTRUCTION | *Banderia Prutenorum* (Jan Długosz, 1448). |
| **Other Regional Principalities** | c. 1404 | Vector SVG fallback | UNCERTAIN | Neutral diamond emblem explicitly labeled as uncertain placeholder. |

## V10 Heraldic `assetType` Taxonomy
To avoid falsely labeling medieval military pennants or dynastic coinage seals as modern national flags, every entry in `HISTORICAL_FLAG_REGISTRY` now carries an explicit `assetType`:
- `flag`: Documented civic or imperial banner (e.g., Holy Roman Empire, Venice, Byzantium).
- `ruler_banner`: Sovereign royal/dynastic standard (e.g., Ming, England, Mamluk, France, Poland).
- `tamga`: Clan/dynastic seal or coinage emblem (e.g., Timurid Empire, Golden Horde, White Horde, Chagatai).
- `military_standard`: Campaign *tugh* or princely regiment standard (e.g., Ottoman Interregnum, Delhi Sultanate, Moscow, fallback).

