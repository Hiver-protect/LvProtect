/**
 * @file musicPlaylists.js
 * @description Catalogue Studio Musique V4 : 36 Playlists YouTube & Spotify multi-genres + Sélection Top 20 Radios Live 24/7.
 */

const STREAM_POOL = {
    nrj: 'https://scdn.nrjaudio.fm/adwz2/fr/30001/mp3_128.mp3',
    skyrock: 'https://icecast.skyrock.net/s/natio_mp3_128k',
    fun: 'https://icecast.radiofrance.fr/fipelectro-midfi.mp3',
    rfm: 'https://stream.rfm.fr/rfm.mp3',
    mouv: 'https://icecast.radiofrance.fr/mouv-midfi.mp3',
    fip: 'https://icecast.radiofrance.fr/fip-midfi.mp3',
    fipRock: 'https://icecast.radiofrance.fr/fiprock-midfi.mp3',
    fipJazz: 'https://icecast.radiofrance.fr/fipjazz-midfi.mp3',
    fipElectro: 'https://icecast.radiofrance.fr/fipelectro-midfi.mp3',
    fipPop: 'https://icecast.radiofrance.fr/fippop-midfi.mp3',
    fipHiphop: 'https://icecast.radiofrance.fr/fiphiphop-midfi.mp3',
    qcChoi: 'http://icecast-choi.rncm.ca/choi.aac',
    qcCfyx: 'http://stream.statsradio.com:8048/stream',
    qcPunk: 'https://stream.radio.co/s904013bb1/listen',
    qcCan: 'https://radio.canadaatlarge.com/listen/canada_at_large/radio.mp3',
    usCtryHwy: 'https://listen.181fm.com/181-highway_128k.mp3',
    usCtryKick: 'https://listen.181fm.com/181-kickincountry_128k.mp3',
    usCtry90s: 'https://listen.181fm.com/181-90scountry_128k.mp3',
    ilr1: 'https://streams.ilovemusic.de/iloveradio1.mp3',
    ilr2: 'https://streams.ilovemusic.de/iloveradio2.mp3'
};

// ==========================================
// 🎵 36 PLAYLISTS CURATED YOUTUBE & SPOTIFY (TOUS GENRES)
// ==========================================
const CURATED_MUSIC_PLAYLISTS = [
    // 🍁 QUÉBEC
    {
        id: 'yt_qc_rap', name: '🍁 Rap Québécois Hits', genre: 'YouTube / Spotify • Rap QC', cat: 'qc', lang: 'fr',
        tracks: ['Loud Toutes les femmes savent danser', 'FouKi Gayé', 'Souldia Survivant', 'Enima De la rue', 'Koriass Cinq à sept', 'Alaclair Ensemble Ça que c\'tait', 'Lost & White-B', 'Rymz & Farfadet']
    },
    {
        id: 'yt_qc_classics', name: '🍁 Grands Classiques Québec', genre: 'YouTube / Spotify • Franco QC', cat: 'qc', lang: 'fr',
        tracks: ['Les Cowboys Fringants Les étoiles filantes', 'Les Cowboys Fringants Toune d\'automne', 'Jean Leloup 1990', 'Les Colocs La rue principale', 'Daniel Bélanger Rêver mieux', 'Harmonium Pour un instant', 'Salebarbes Gin à l\'eau salée']
    },
    {
        id: 'yt_qc_pop', name: '🍁 Pop & Nouveautés Québec', genre: 'YouTube / Spotify • Pop QC', cat: 'qc', lang: 'fr',
        tracks: ['Charlotte Cardin Confetti', 'Charlotte Cardin Feel Good', 'Roxane Bruneau Des p\'tits bouts de toi', 'Jay Scøtt Copilote', '2Frères Nous autres', 'Kain Embarque ma belle', 'Marc Dupré Nous sommes les mêmes']
    },
    {
        id: 'yt_qc_party', name: '🍁 Party & Chalet Québec', genre: 'YouTube / Spotify • Party QC', cat: 'qc', lang: 'fr',
        tracks: ['Les Trois Accords Hawaiienne', 'Bleu Jeans Bleu Coton Ouaté', 'Les Cowboys Fringants L\'Amérique pleure', 'Éric Lapointe N\'importe quoi', 'Offenbach Ayoye', 'Bob Bissonnette Mettre du tape su\' ma palette']
    },

    // 🔥 RAP FR / DRILL / URBAIN
    {
        id: 'yt_rap_fr_top', name: '🇫🇷 Top Rap Français 2026', genre: 'Spotify / YouTube • Rap FR', cat: 'rap', lang: 'fr',
        tracks: ['Ninho Jefe', 'SDM Bolide Allemand', 'Tiakola Gasolina', 'Gazo Die', 'Werenoi Laboratoire', 'Jul Bande Organisée', 'Hamza Fade Up', 'PLK Demain']
    },
    {
        id: 'yt_rap_fr_chill', name: '🇫🇷 Rap FR Cloud & Mélodique', genre: 'Spotify / YouTube • Melodic FR', cat: 'rap', lang: 'fr',
        tracks: ['PNL Au DD', 'Damso Macarena', 'Nekfeu On verra', 'Lomepal Yeux disent', 'Laylow Trinityville', 'Orelsan La quête', 'Josman J\'aime bien']
    },
    {
        id: 'yt_rap_fr_drill', name: '🇫🇷 Drill & Trap Énervé FR', genre: 'Spotify / YouTube • Drill FR', cat: 'rap', lang: 'fr',
        tracks: ['Gazo Drill FR 4', 'Freeze Corleone Shavkat', 'Ziak Fixette', 'Kaaris Zoo', 'Niska Réseaux', 'Koba LaD Train de vie', '1PLIKÉ140']
    },
    {
        id: 'yt_rap_us_top', name: '🇺🇸 US Rap & Trap Bangers', genre: 'Spotify / YouTube • Rap US', cat: 'rap', lang: 'en',
        tracks: ['Travis Scott FE!N', 'Kendrick Lamar Not Like Us', 'Future Like That', '21 Savage Redrum', 'Drake God\'s Plan', 'Metro Boomin Superhero', 'Playboi Carti Sky']
    },
    {
        id: 'yt_rap_us_old', name: '🇺🇸 90s / 2000s Hip-Hop Legends', genre: 'Spotify / YouTube • Old School', cat: 'rap', lang: 'en',
        tracks: ['Eminem Lose Yourself', '50 Cent In Da Club', 'Dr Dre Still D.R.E.', '2Pac California Love', 'Notorious B.I.G. Hypnotize', 'Snoop Dogg Gin and Juice', 'Kanye West Stronger']
    },
    {
        id: 'yt_rnb_vibes', name: '✨ R&B & Late Night Vibes', genre: 'Spotify / YouTube • R&B', cat: 'rap', lang: 'en',
        tracks: ['The Weeknd Blinding Lights', 'SZA Kill Bill', 'Frank Ocean Nights', 'Bryson Tiller Don\'t', 'Chris Brown Under The Influence', 'Brent Faiyaz Dead Man Walking']
    },

    // 🤠 COUNTRY
    {
        id: 'yt_ctry_modern', name: '🤠 Modern Country Hits 2026', genre: 'Spotify / YouTube • Country', cat: 'country', lang: 'en',
        tracks: ['Morgan Wallen Last Night', 'Luke Combs Fast Car', 'Zach Bryan Something in the Orange', 'Shaboozey A Bar Song Tipsy', 'Post Malone I Had Some Help', 'Jelly Roll Save Me', 'Bailey Zimmerman Rock and a Hard Place']
    },
    {
        id: 'yt_ctry_road', name: '🤠 Country Road & Classics', genre: 'Spotify / YouTube • Classics', cat: 'country', lang: 'en',
        tracks: ['John Denver Take Me Home Country Roads', 'Chris Stapleton Tennessee Whiskey', 'Luke Bryan Country Girl Shake It For Me', 'Darius Rucker Wagon Wheel', 'Johnny Cash Ring of Fire', 'Garth Brooks Friends in Low Places']
    },
    {
        id: 'yt_ctry_qc', name: '🤠 Country Québécois & Franco', genre: 'Spotify / YouTube • Country QC', cat: 'country', lang: 'fr',
        tracks: ['Matt Lang Get Dirty', 'Phil Lauzon', 'Guylaine Tanguay', 'Paul Daraîche', 'Patrick Norman Quand on est en amour', 'Francis Degrandpré']
    },
    {
        id: 'yt_ctry_rock', name: '🤠 Outlaw & Southern Rock', genre: 'Spotify / YouTube • Country Rock', cat: 'country', lang: 'en',
        tracks: ['Lynyrd Skynyrd Sweet Home Alabama', 'Creedence Clearwater Revival Fortunate Son', 'Kid Rock All Summer Long', 'Eric Church Springsteen', 'Hardy Truck Bed']
    },

    // ⚡ ÉLECTRO / PHONK / GAMING
    {
        id: 'yt_electro_edm', name: '⚡ Festival EDM & House 2026', genre: 'Spotify / YouTube • Electro', cat: 'electro', lang: 'en',
        tracks: ['David Guetta I\'m Good Blue', 'Calvin Harris Summer', 'Avicii Levels', 'Martin Garrix Animals', 'Fred again Delilah', 'Tiesto The Business', 'Swedish House Mafia Don\'t You Worry Child']
    },
    {
        id: 'yt_phonk_drift', name: '🏎️ Drift Phonk & Gym Bass', genre: 'Spotify / YouTube • Phonk', cat: 'electro', lang: 'en',
        tracks: ['Kordhell Murder In My Mind', 'DVRST Close Eyes', 'INTERWORLD METAMORPHOSIS', 'MoonDeity NEON BLADE', 'PlayaPhonk Phonky Town', 'Hensonn Sahara']
    },
    {
        id: 'yt_gaming_ncs', name: '🎮 Gaming Mix & NCS Energy', genre: 'YouTube / Spotify • Gaming', cat: 'electro', lang: 'en',
        tracks: ['Alan Walker Faded', 'Cartoon On & On NCS', 'Elektronomia Sky High', 'Different Heaven Nekozilla', 'Marshmello Alone', 'TheFatRat Unity', 'Tobu Candyland']
    },
    {
        id: 'yt_techno_club', name: '⚡ Techno, Hardstyle & Rave', genre: 'Spotify / YouTube • Techno', cat: 'electro', lang: 'en',
        tracks: ['Peggy Gou It Goes Like Nanana', 'Charlotte de Witte', 'Amelie Lens', 'Scooter Hyper Hyper', 'Darude Sandstorm', 'Fisher Losing It']
    },
    {
        id: 'yt_synthwave', name: '🌃 Synthwave & Cyberpunk Drive', genre: 'Spotify / YouTube • Retrowave', cat: 'electro', lang: 'en',
        tracks: ['Kavinsky Nightcall', 'M83 Midnight City', 'The Midnight Sunset', 'Carpenter Brut Turbo Killer', 'Perturbator Future Club', 'Daft Punk Instant Crush']
    },

    // 🎸 ROCK / MÉTAL / PUNK
    {
        id: 'yt_rock_classics', name: '🎸 Classic Rock Anthems', genre: 'Spotify / YouTube • Rock', cat: 'rock', lang: 'en',
        tracks: ['AC/DC Back In Black', 'Queen Bohemian Rhapsody', 'Guns N\' Roses Sweet Child O\' Mine', 'Nirvana Smells Like Teen Spirit', 'Bon Jovi Livin\' On A Prayer', 'Red Hot Chili Peppers Californication']
    },
    {
        id: 'yt_metal_gym', name: '🤘 Metal & Hard Rock Workout', genre: 'Spotify / YouTube • Metal', cat: 'rock', lang: 'en',
        tracks: ['Metallica Enter Sandman', 'Linkin Park Numb', 'Linkin Park In The End', 'System Of A Down Chop Suey', 'Slipknot Duality', 'Rammstein Du Hast', 'Disturbed Down With The Sickness']
    },
    {
        id: 'yt_punk_skate', name: '🛹 Pop Punk & Skate Rock', genre: 'Spotify / YouTube • Punk', cat: 'rock', lang: 'en',
        tracks: ['Green Day Basket Case', 'Blink-182 All The Small Things', 'Sum 41 In Too Deep', 'The Offspring The Kids Aren\'t Alright', 'Simple Plan I\'m Just A Kid', 'Paramore Misery Business']
    },

    // 🎉 POP / HITS / PARTY
    {
        id: 'yt_pop_hits', name: '🎉 Top Global Pop Hits 2026', genre: 'Spotify / YouTube • Pop Hits', cat: 'pop', lang: 'en',
        tracks: ['Sabrina Carpenter Espresso', 'Billie Eilish Birds of a Feather', 'Benson Boone Beautiful Things', 'Dua Lipa Levitating', 'Bruno Mars Die With A Smile', 'Teddy Swims Lose Control']
    },
    {
        id: 'yt_fr_pop', name: '🇫🇷 Pop & Variété Française', genre: 'Spotify / YouTube • Pop FR', cat: 'fr', lang: 'fr',
        tracks: ['Stromae Alors on danse', 'Angèle Bruxelles je t\'aime', 'Indila Dernière danse', 'Gims Bella', 'Slimane Mon amour', 'Pierre Garnier Ceux qu\'on était', 'Vianney Beau-papa']
    },
    {
        id: 'yt_party_night', name: '🪩 Soirée & Club Bangers', genre: 'Spotify / YouTube • Party', cat: 'pop', lang: 'en',
        tracks: ['Pitbull Give Me Everything', 'LMFAO Party Rock Anthem', 'Usher Yeah', 'Flo Rida Low', 'Black Eyed Peas I Gotta Feeling', 'Rihanna We Found Love']
    },

    // 🎧 LO-FI / CHILL / STUDY
    {
        id: 'yt_lofi_study', name: '🎧 Lo-Fi Beats & Focus Study', genre: 'YouTube / Spotify • Lo-Fi', cat: 'chill', lang: 'en',
        tracks: ['Lofi hip hop beats to relax study to', 'Chillhop essentials lofi mix', 'Jinsang Affection lofi', 'Idealism Controlla lofi', 'Nujabes Feather', 'Kupla Kingdom in Blue']
    },
    {
        id: 'yt_acoustic_chill', name: '☕ Acoustic & Coffeehouse Chill', genre: 'Spotify / YouTube • Acoustic', cat: 'chill', lang: 'en',
        tracks: ['Ed Sheeran Photograph', 'Vance Joy Riptide', 'Passenger Let Her Go', 'Lewis Capaldi Someone You Loved', 'John Mayer Slow Dancing in a Burning Room']
    },
    {
        id: 'yt_piano_ambient', name: '🎹 Piano & Ambient Sleep', genre: 'Spotify / YouTube • Ambient', cat: 'chill', lang: 'en',
        tracks: ['Ludovico Einaudi Nuvole Bianche', 'Yiruma River Flows in You', 'Hans Zimmer Interstellar Main Theme', 'Max Richter On the Nature of Daylight']
    },

    // 💃 LATINO / AFRO
    {
        id: 'yt_latino_hits', name: '💃 Reggaeton & Latino Party', genre: 'Spotify / YouTube • Latino', cat: 'latino', lang: 'es',
        tracks: ['Bad Bunny Tití Me Preguntó', 'Daddy Yankee Gasolina', 'Karol G Provenza', 'Feid Luna', 'J Balvin Mi Gente', 'Luis Fonsi Despacito']
    },
    {
        id: 'yt_afro_vibes', name: '🌍 Afrobeats & Amapiano Vibes', genre: 'Spotify / YouTube • Afro', cat: 'latino', lang: 'en',
        tracks: ['Rema Calm Down', 'Burna Boy Last Last', 'Aya Nakamura Djadja', 'Wizkid Essence', 'Tyla Water', 'Omah Lay Soso']
    },

    // 📼 RÉTRO 80s / 90s / 2000s
    {
        id: 'yt_retro_80s', name: '📼 Best of 80s Classics', genre: 'Spotify / YouTube • 80s', cat: 'retro', lang: 'en',
        tracks: ['a-ha Take On Me', 'Michael Jackson Billie Jean', 'Toto Africa', 'Journey Don\'t Stop Believin\'', 'Whitney Houston I Wanna Dance With Somebody', 'Tears For Fears Everybody Wants To Rule The World']
    },
    {
        id: 'yt_retro_90s', name: '📼 90s Throwback Hits', genre: 'Spotify / YouTube • 90s', cat: 'retro', lang: 'en',
        tracks: ['Backstreet Boys I Want It That Way', 'Oasis Wonderwall', 'Haddaway What Is Love', 'Daft Punk Around The World', 'Spice Girls Wannabe', 'Coolio Gangsta\'s Paradise']
    },
    {
        id: 'yt_retro_2000s', name: '📼 Années 2000 Nostalgie', genre: 'Spotify / YouTube • 2000s', cat: 'retro', lang: 'fr',
        tracks: ['Akon Smack That', 'Katy Perry Firework', 'Lady Gaga Poker Face', 'Black Eyed Peas Boom Boom Pow', 'Diam\'s La Boulette', 'K-Maro Femme Like U']
    },

    // 🎬 ANIME / SOUNDTRACKS
    {
        id: 'yt_anime_op', name: '🎌 Anime Openings & OST Hype', genre: 'YouTube / Spotify • Anime', cat: 'electro', lang: 'jp',
        tracks: ['YOASOBI Idol', 'LiSA Gurenge Demon Slayer', 'Kenshi Yonezu KICK BACK Chainsaw Man', 'Creepy Nuts Bling-Bang-Bang-Born', 'Aimer Zankyosanka', 'Blue Bird Naruto']
    },
    {
        id: 'yt_movie_epic', name: '🎬 Epic Movie & Gaming OST', genre: 'YouTube / Spotify • Epic OST', cat: 'chill', lang: 'en',
        tracks: ['Hans Zimmer Time Inception', 'Pirates of the Caribbean He\'s a Pirate', 'Skyrim Dragonborn Theme', 'Halo Theme Mjolnir Mix', 'Two Steps From Hell Victory']
    },
    {
        id: 'yt_workout_mix', name: '💪 Gym & Motivation Mix 2026', genre: 'Spotify / YouTube • Workout', cat: 'rap', lang: 'en',
        tracks: ['Eminem Till I Collapse', 'Survivor Eye of the Tiger', 'Kanye West Power', 'NEFFEX Fight Back', 'Imagine Dragons Believer', 'David Guetta Titanium']
    }
];

// ==========================================
// 📻 SÉLECTION TOP 20 RADIOS LIVE 24/7 (VÉRIFIÉES & CLEAN)
// ==========================================
const TOP_LIVE_RADIOS = [
    ['rad_qc_cfyx',   '🍁 CFYX 93.3 Rimouski (QC)',   'Radio QC • Hits & Pop',       'qc',      'fr', STREAM_POOL.qcCfyx],
    ['rad_qc_choi',   '🍁 CHOI 98.1 Radio X (QC)',    'Radio QC • Rock & Live',      'qc',      'fr', STREAM_POOL.qcChoi],
    ['rad_qc_can',    '🍁 Canada At Large (QC)',      'Radio QC • Détente & Hits',   'qc',      'fr', STREAM_POOL.qcCan],
    ['rad_qc_punk',   '🍁 Punk & Rock Canada (QC)',   'Radio QC • Rock / Punk',      'qc',      'fr', STREAM_POOL.qcPunk],
    ['rad_fr_nrj',    '🇫🇷 NRJ Hits Live',             'Radio FR • Top Hits',         'fr',      'fr', STREAM_POOL.nrj],
    ['rad_fr_sky',    '🇫🇷 Skyrock Rap FR',            'Radio FR • Rap Français',     'rap',     'fr', STREAM_POOL.skyrock],
    ['rad_fr_mouv',   '🇫🇷 Mouv\' Rap & R&B',          'Radio FR • Urbain',           'rap',     'fr', STREAM_POOL.mouv],
    ['rad_fr_rfm',    '🇫🇷 RFM Classics FR',           'Radio FR • Classiques',       'retro',   'fr', STREAM_POOL.rfm],
    ['rad_fr_fip',    '🇫🇷 FIP Éclectique',            'Radio FR • Culture & Chill',  'chill',   'fr', STREAM_POOL.fip],
    ['rad_fr_felec',  '🇫🇷 FIP Électro Live',          'Radio FR • Deep & Electro',   'electro', 'fr', STREAM_POOL.fipElectro],
    ['rad_fr_frock',  '🇫🇷 FIP Rock Live',             'Radio FR • Rock & Indie',     'rock',    'fr', STREAM_POOL.fipRock],
    ['rad_fr_fjazz',  '🇫🇷 FIP Jazz Live',             'Radio FR • Jazz & Lounge',    'chill',   'fr', STREAM_POOL.fipJazz],
    ['rad_fr_fpop',   '🇫🇷 FIP Pop Live',              'Radio FR • Pop FR',           'pop',     'fr', STREAM_POOL.fipPop],
    ['rad_fr_fhh',    '🇫🇷 FIP Hip-Hop Live',          'Radio FR • Hip-Hop',          'rap',     'fr', STREAM_POOL.fipHiphop],
    ['rad_ctry_hwy',  '🤠 181.FM Highway Country',    'Radio Country • Top Hits',    'country', 'en', STREAM_POOL.usCtryHwy],
    ['rad_ctry_kick', '🤠 181.FM Kickin\' Country',   'Radio Country • Modern',      'country', 'en', STREAM_POOL.usCtryKick],
    ['rad_ctry_90s',  '🤠 181.FM 90s Country',        'Radio Country • Classics',    'country', 'en', STREAM_POOL.usCtry90s],
    ['rad_ilr_hits',  '🎉 I Love Radio Hits 24/7',    'Radio EN • Top 40 & Club',    'pop',     'en', STREAM_POOL.ilr1],
    ['rad_ilr_dance', '⚡ I Love Dance & Electro',    'Radio EN • EDM / Dance',      'electro', 'en', STREAM_POOL.ilr2],
    ['lofi',          '🎧 Lo-Fi & Chill Live 24/7',   'Radio • Study & Focus',       'chill',   'en', STREAM_POOL.fipJazz]
];

const AUTO_PLAYLISTS = {};

for (const pl of CURATED_MUSIC_PLAYLISTS) {
    AUTO_PLAYLISTS[pl.id] = {
        id: pl.id,
        name: pl.name,
        genre: pl.genre,
        cat: pl.cat,
        lang: pl.lang,
        kind: 'music',
        source: 'YouTube / Spotify',
        tracks: pl.tracks
    };
}

for (const [id, name, genre, cat, lang, streamUrl] of TOP_LIVE_RADIOS) {
    AUTO_PLAYLISTS[id] = {
        id,
        name,
        genre,
        cat,
        lang,
        kind: 'radio',
        source: 'Radio Live 24/7',
        streamUrl
    };
}

module.exports = { AUTO_PLAYLISTS, CURATED_MUSIC_PLAYLISTS, TOP_LIVE_RADIOS };
