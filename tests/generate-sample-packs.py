#!/usr/bin/env python3
"""Generate clearly-labeled Public Domain & Original CC0 sample import packs
for testing Grace and Mercy 'app church' importers (JSON, CSV, TXT, SQLite).

NO copyrighted Bible translations or copyrighted Haitian songbooks are included.
"""
import csv
import json
import os
import sqlite3

SAMPLES_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "samples")
os.makedirs(SAMPLES_DIR, exist_ok=True)

# Public-domain sample verses (KJV 1769 & Louis Segond 1910)
BIBLE_VERSES = [
    ("KJV (PD)", "EN", "Psalms", 23, 1, "The LORD is my shepherd; I shall not want."),
    ("KJV (PD)", "EN", "Psalms", 23, 2, "He maketh me to lie down in green pastures: he leadeth me beside the still waters."),
    ("KJV (PD)", "EN", "Psalms", 23, 3, "He restoreth my soul: he leadeth me in the paths of righteousness for his name's sake."),
    ("KJV (PD)", "EN", "John", 3, 16, "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life."),
    ("KJV (PD)", "EN", "John", 3, 17, "For God sent not his Son into the world to condemn the world; but that the world through him might be saved."),
    ("KJV (PD)", "EN", "Romans", 8, 28, "And we know that all things work together for good to them that love God, to them who are the called according to his purpose."),
    ("KJV (PD)", "EN", "Philippians", 4, 6, "Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God."),
    ("KJV (PD)", "EN", "Philippians", 4, 7, "And the peace of God, which passeth all understanding, shall keep your hearts and minds through Christ Jesus."),
    ("LSG 1910 (PD)", "FR", "Psaumes", 23, 1, "L'Éternel est mon berger: je ne manquerai de rien."),
    ("LSG 1910 (PD)", "FR", "Psaumes", 23, 2, "Il me fait reposer dans de verts pâturages, Il me dirige près des eaux paisibles."),
    ("LSG 1910 (PD)", "FR", "Psaumes", 23, 3, "Il restaure mon âme, Il me conduit dans les sentiers de la justice, A cause de son nom."),
    ("LSG 1910 (PD)", "FR", "Jean", 3, 16, "Car Dieu a tant aimé le monde qu'il a donné son Fils unique, afin que quiconque croit en lui ne périsse point, mais qu'il ait la vie éternelle."),
    ("LSG 1910 (PD)", "FR", "Jean", 3, 17, "Dieu, en effet, n'a pas envoyé son Fils dans le monde pour qu'il juge le monde, mais pour que le monde soit sauvé par lui."),
    ("LSG 1910 (PD)", "FR", "Romains", 8, 28, "Nous savons, du reste, que toutes choses concourent au bien de ceux qui aiment Dieu, de ceux qui sont appelés selon son dessein."),
    ("LSG 1910 (PD)", "FR", "Philippiens", 4, 6, "Ne vous inquiétez de rien; mais en toute chose faites connaître vos besoins à Dieu par des prières et des supplications, avec des actions de grâces."),
    ("LSG 1910 (PD)", "FR", "Philippiens", 4, 7, "Et la paix de Dieu, qui surpasse toute intelligence, gardera vos cœurs et vos pensées en Jésus Christ."),
]

# Strictly Public Domain / Original CC0 sample songs
SONGS = [
    {
        "title": "Amazing Grace (Sample PD)",
        "author": "John Newton (1779, Public Domain)",
        "book": "Public Domain Hymns",
        "language": "EN",
        "key": "G",
        "number": "1",
        "license": "Public Domain",
        "sections": [
            {
                "label": "Verse 1",
                "lyrics": "Amazing grace! how sweet the sound,\nThat saved a wretch like me!\nI once was lost, but now am found;\nWas blind, but now I see.",
                "chords": "[G]Amazing grace! how [C]sweet the [G]sound,\nThat saved a wretch like [D]me!\nI [G]once was lost, but [C]now am [G]found;\nWas blind, but [D]now I [G]see."
            },
            {
                "label": "Verse 2",
                "lyrics": "'Twas grace that taught my heart to fear,\nAnd grace my fears relieved;\nHow precious did that grace appear\nThe hour I first believed!",
                "chords": "[G]'Twas grace that taught my [C]heart to [G]fear,\nAnd grace my fears re[D]lieved;\nHow [G]precious did that [C]grace ap[G]pear\nThe hour I [D]first be[G]lieved!"
            },
            {
                "label": "Verse 3",
                "lyrics": "Through many dangers, toils and snares,\nI have already come;\n'Tis grace hath brought me safe thus far,\nAnd grace will lead me home.",
                "chords": "[G]Through many dangers, [C]toils and [G]snares,\nI have already [D]come;\n'Tis [G]grace hath brought me [C]safe thus [G]far,\nAnd grace will [D]lead me [G]home."
            }
        ]
    },
    {
        "title": "Gras ak Mizèrikòd — Welcome Call (Original CC0)",
        "author": "Grace & Mercy Sample (CC0)",
        "book": "Template Haitian Pack (User Import)",
        "language": "HT/FR",
        "key": "C",
        "number": "001",
        "license": "CC0 Original Demo",
        "sections": [
            {
                "label": "Kouplè 1 / Intro",
                "lyrics": "Byenveni nan legliz Grace and Mercy,\nKote renmen ak lapè ap koule;\nAnn chante pou Granmèt la jodi a,\nLi bon pou nou, Li fidèl pou toutan.",
                "chords": "[C]Byenveni nan legliz [F]Grace and [C]Mercy,\nKote renmen ak lapè ap [G]koule;\nAnn [C]chante pou Granmèt la [F]jodi [C]a,\nLi bon pou nou, Li [G]fidèl pou tou[C]tan."
            },
            {
                "label": "Refren",
                "lyrics": "Gras ak mizèrikòd, maten apre maten,\nNou di W mèsi, Senyè, pou fidelite W!\nGrâce et miséricorde, chaque jour nouveau,\nNous Te louons, Seigneur, de tout notre cœur!",
                "chords": "[F]Gras ak mizèrikòd, [C]maten apre maten,\nNou di W [G]mèsi, Senyè, pou fidelite [C]W!\n[F]Grâce et miséricorde, [C]chaque jour nouveau,\nNous Te [G]louons, Seigneur, de tout notre [C]cœur!"
            }
        ]
    }
]

# 1. JSON Song Pack
with open(os.path.join(SAMPLES_DIR, "sample-song-pack-pd.json"), "w", encoding="utf-8") as f:
    json.dump({
        "packName": "Grace & Mercy Sample Song Pack (PD/CC0)",
        "license": "Public Domain & CC0 Original Template — Safe for GitHub",
        "type": "songs",
        "songs": SONGS
    }, f, ensure_ascii=False, indent=2)

# 2. JSON Bible Pack
with open(os.path.join(SAMPLES_DIR, "sample-bible-pack-pd.json"), "w", encoding="utf-8") as f:
    json.dump({
        "packName": "Sample Bilingual Bible Pack (KJV 1769 + LSG 1910 PD)",
        "license": "Public Domain",
        "type": "bible",
        "verses": [
            {"translation": tr, "language": lang, "book": bk, "chapter": ch, "verse": vs, "text": tx}
            for tr, lang, bk, ch, vs, tx in BIBLE_VERSES
        ]
    }, f, ensure_ascii=False, indent=2)

# 3. CSV Bible Pack
with open(os.path.join(SAMPLES_DIR, "sample-bible-pd.csv"), "w", encoding="utf-8", newline="") as f:
    w = csv.writer(f)
    w.writerow(["translation", "language", "book", "chapter", "verse", "text"])
    for row in BIBLE_VERSES:
        w.writerow(row)

# 4. CSV Songbook Template
with open(os.path.join(SAMPLES_DIR, "sample-songbook-template.csv"), "w", encoding="utf-8", newline="") as f:
    w = csv.writer(f)
    w.writerow(["book", "number", "title", "author", "language", "key", "section", "lyrics", "chords"])
    for s in SONGS:
        for sec in s["sections"]:
            w.writerow([s["book"], s["number"], s["title"], s["author"], s["language"], s["key"], sec["label"], sec["lyrics"], sec["chords"]])

# 5. TXT Song Format
with open(os.path.join(SAMPLES_DIR, "sample-song-pd.txt"), "w", encoding="utf-8") as f:
    f.write("""Title: Holy, Holy, Holy (Sample PD)
Author: Reginald Heber (1826, Public Domain)
Book: Public Domain Hymns
Language: EN
Key: D

[Verse 1]
Holy, holy, holy! Lord God Almighty!
Early in the morning our song shall rise to Thee;
Holy, holy, holy, merciful and mighty!
God in three Persons, blessed Trinity!

[Verse 2]
Holy, holy, holy! all the saints adore Thee,
Casting down their golden crowns around the glassy sea;
Cherubim and seraphim falling down before Thee,
Who wert, and art, and evermore shalt be.
""")

# 6. Real SQLite 3 Database (Bible + Songs) for pure-JS SQLite reader verification!
db_path = os.path.join(SAMPLES_DIR, "sample-church-pd.sqlite")
if os.path.exists(db_path):
    os.remove(db_path)

conn = sqlite3.connect(db_path)
conn.execute("PRAGMA journal_mode=DELETE;")
conn.execute("PRAGMA page_size=4096;")
cur = conn.cursor()
cur.execute("""
    CREATE TABLE verses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        translation TEXT NOT NULL,
        language TEXT NOT NULL,
        book TEXT NOT NULL,
        chapter INTEGER NOT NULL,
        verse INTEGER NOT NULL,
        text TEXT NOT NULL
    )
""")
cur.executemany(
    "INSERT INTO verses (translation, language, book, chapter, verse, text) VALUES (?, ?, ?, ?, ?, ?)",
    BIBLE_VERSES
)
cur.execute("""
    CREATE TABLE songs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        book TEXT,
        number TEXT,
        title TEXT NOT NULL,
        author TEXT,
        language TEXT,
        song_key TEXT,
        lyrics TEXT NOT NULL
    )
""")
for s in SONGS:
    full_lyrics = "\n\n".join(f"[{sec['label']}]\n{sec['lyrics']}" for sec in s["sections"])
    cur.execute(
        "INSERT INTO songs (book, number, title, author, language, song_key, lyrics) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (s["book"], s["number"], s["title"], s["author"], s["language"], s["key"], full_lyrics)
    )
conn.commit()
conn.close()

# 7. Large multi-page SQLite DB (for stress-testing interior B-tree pages + UTF-8)
big_db_path = os.path.join(SAMPLES_DIR, "test-multipage-btree.sqlite")
if os.path.exists(big_db_path):
    os.remove(big_db_path)
conn2 = sqlite3.connect(big_db_path)
conn2.execute("PRAGMA journal_mode=DELETE;")
conn2.execute("PRAGMA page_size=1024;")
cur2 = conn2.cursor()
cur2.execute("CREATE TABLE verses (id INTEGER PRIMARY KEY, translation TEXT, book TEXT, chapter INTEGER, verse INTEGER, text TEXT)")
for i in range(1, 181):
    cur2.execute(
        "INSERT INTO verses VALUES (?, ?, ?, ?, ?, ?)",
        (i, "TEST (PD)", "Psalms", (i // 30) + 1, (i % 30) + 1,
         f"Sample verse {i} with UTF-8 accents: Grâce, miséricorde, Éternel, cœur, byenveni legliz la — peace & hope! " + ("x" * (80 if i % 25 == 0 else 10)))
    )
# Add one huge row forcing overflow pages (>1024 bytes)
cur2.execute(
    "INSERT INTO verses VALUES (?, ?, ?, ?, ?, ?)",
    (181, "TEST (PD)", "OverflowBook", 1, 1, "OVERFLOW_START " + ("Grâce & Miséricorde — " * 120) + " OVERFLOW_END")
)
conn2.commit()
conn2.close()

print("Generated sample packs in:", SAMPLES_DIR)
for fn in sorted(os.listdir(SAMPLES_DIR)):
    print(" -", fn, os.path.getsize(os.path.join(SAMPLES_DIR, fn)), "bytes")
