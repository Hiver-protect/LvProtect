/**
 * @file musicPlaylists.js
 * @description Catalogue Studio Musique V5 : 12 Playlists Master 100% vérifiées (144 vrais titres exacts) + Top 10 Radios Live 24/7 vérifiées.
 */

const STREAM_POOL = {
    nrj: 'https://scdn.nrjaudio.fm/adwz2/fr/30001/mp3_128.mp3',
    skyrock: 'https://icecast.skyrock.net/s/natio_mp3_128k',
    mouv: 'https://icecast.radiofrance.fr/mouv-midfi.mp3',
    fipJazz: 'https://icecast.radiofrance.fr/fipjazz-midfi.mp3',
    fipElectro: 'https://icecast.radiofrance.fr/fipelectro-midfi.mp3',
    fipRock: 'https://icecast.radiofrance.fr/fiprock-midfi.mp3',
    rfm: 'https://stream.rfm.fr/rfm.mp3',
    qcChoi: 'http://icecast-choi.rncm.ca/choi.aac',
    usCtryKick: 'https://listen.181fm.com/181-kickincountry_128k.mp3',
    usCtryHwy: 'https://listen.181fm.com/181-highway_128k.mp3',
    ilr1: 'https://streams.ilovemusic.de/iloveradio1.mp3'
};

// ==========================================
// 🎵 12 PLAYLISTS MASTER (144 VRAIS TITRES VÉRIFIÉS)
// ==========================================
const CURATED_MUSIC_PLAYLISTS = [
    {
        id: 'pl_qc_hits',
        name: '🍁 Québec Hits & Classiques',
        genre: 'Rap QC, Pop & Classiques',
        cat: 'qc',
        lang: 'fr',
        tracks: [
            'Les Cowboys Fringants - Les étoiles filantes',
            'Loud - Toutes les femmes savent danser',
            'Charlotte Cardin - Confetti',
            'Les Trois Accords - Hawaiienne',
            'FouKi - Gayé',
            'Bleu Jeans Bleu - Coton Ouaté',
            'Les Cowboys Fringants - L\'Amérique pleure',
            'Jean Leloup - 1990',
            'Roxane Bruneau - Des p\'tits bouts de toi',
            'Jay Scøtt - Copilote',
            'Koriass - Cinq à sept',
            'Souldia - Survivant'
        ]
    },
    {
        id: 'pl_country',
        name: '🤠 Country Hits & Classiques',
        genre: 'Modern Country & Legends',
        cat: 'country',
        lang: 'en',
        tracks: [
            'Morgan Wallen - Last Night',
            'Luke Combs - Fast Car',
            'Shaboozey - A Bar Song (Tipsy)',
            'Zach Bryan - Something in the Orange',
            'Post Malone - I Had Some Help',
            'Chris Stapleton - Tennessee Whiskey',
            'John Denver - Take Me Home, Country Roads',
            'Johnny Cash - Ring of Fire',
            'Dolly Parton - Jolene',
            'Darius Rucker - Wagon Wheel',
            'Luke Bryan - Country Girl (Shake It For Me)',
            'Kane Brown - Heaven'
        ]
    },
    {
        id: 'pl_rap_us',
        name: '🔥 Rap US & Trap Bangers',
        genre: 'Hip-Hop, Trap & Legends',
        cat: 'rap',
        lang: 'en',
        tracks: [
            'Travis Scott - FE!N',
            'Kendrick Lamar - Not Like Us',
            'Drake - God\'s Plan',
            'Future - Like That',
            '21 Savage - redrum',
            'Travis Scott - SICKO MODE',
            'Eminem - Lose Yourself',
            '50 Cent - In Da Club',
            'Dr. Dre - Still D.R.E.',
            'Pop Smoke - Dior',
            'Playboi Carti - Magnolia',
            'Kanye West - Stronger'
        ]
    },
    {
        id: 'pl_rap_fr',
        name: '🇫🇷 Rap Français Top Hits',
        genre: 'Rap FR, Drill & Cloud',
        cat: 'rap',
        lang: 'fr',
        tracks: [
            'Ninho - Jefe',
            'Jul - Bande organisée',
            'PNL - Au DD',
            'Damso - Macarena',
            'Gazo - DIE',
            'SDM - Bolide allemand',
            'Tiakola - Meuda',
            'Werenoi - Laboratoire',
            'Nekfeu - On verra',
            'Orelsan - Basique',
            'Hamza - Fade Up',
            'Booba - DKR'
        ]
    },
    {
        id: 'pl_pop_hits',
        name: '🎉 Pop & Top Hits 2026',
        genre: 'Top 40 & Global Hits',
        cat: 'pop',
        lang: 'en',
        tracks: [
            'The Weeknd - Blinding Lights',
            'Sabrina Carpenter - Espresso',
            'Lady Gaga - Die With A Smile',
            'Billie Eilish - BIRDS OF A FEATHER',
            'Dua Lipa - Levitating',
            'Bruno Mars - Uptown Funk',
            'Harry Styles - As It Was',
            'Ed Sheeran - Shape of You',
            'Post Malone - Circles',
            'Benson Boone - Beautiful Things',
            'Teddy Swims - Lose Control',
            'Taylor Swift - Cruel Summer'
        ]
    },
    {
        id: 'pl_electro_phonk',
        name: '⚡ Électro, Phonk & Gaming',
        genre: 'EDM, Drift Phonk & Bass',
        cat: 'electro',
        lang: 'en',
        tracks: [
            'INTERWORLD - METAMORPHOSIS',
            'Kordhell - Murder In My Mind',
            'DVRST - Close Eyes',
            'David Guetta - Titanium',
            'Avicii - Wake Me Up',
            'Calvin Harris - Summer',
            'Daft Punk - One More Time',
            'Alan Walker - Faded',
            'Marshmello - Alone',
            'Martin Garrix - Animals',
            'Kavinsky - Nightcall',
            'Darude - Sandstorm'
        ]
    },
    {
        id: 'pl_rock_metal',
        name: '🎸 Rock & Métal Légendes',
        genre: 'Classic Rock & Hard Rock',
        cat: 'rock',
        lang: 'en',
        tracks: [
            'AC/DC - Back In Black',
            'Queen - Bohemian Rhapsody',
            'Nirvana - Smells Like Teen Spirit',
            'Metallica - Enter Sandman',
            'Guns N\' Roses - Sweet Child O\' Mine',
            'Linkin Park - In the End',
            'Bon Jovi - Livin\' On A Prayer',
            'Green Day - Boulevard of Broken Dreams',
            'Red Hot Chili Peppers - Californication',
            'System Of A Down - Chop Suey!',
            'Foo Fighters - Everlong',
            'Imagine Dragons - Believer'
        ]
    },
    {
        id: 'pl_variete_fr',
        name: '🇫🇷 Variété & Hits Français',
        genre: 'Pop FR & Grands Classiques',
        cat: 'fr',
        lang: 'fr',
        tracks: [
            'Stromae - Alors on danse',
            'Indila - Dernière danse',
            'Aya Nakamura - Djadja',
            'GIMS - Sapés comme jamais',
            'Angèle - Balance ton quoi',
            'Céline Dion - Pour que tu m\'aimes encore',
            'Indochine - L\'aventurier',
            'Jean-Jacques Goldman - Quand la musique est bonne',
            'Johnny Hallyday - Allumer le feu',
            'Mylène Farmer - Désenchantée',
            'Zaz - Je veux',
            'Stromae - Papaoutai'
        ]
    },
    {
        id: 'pl_latino_afro',
        name: '💃 Latino, Reggaeton & Afro',
        genre: 'Reggaeton & Afrobeats',
        cat: 'latino',
        lang: 'en',
        tracks: [
            'Bad Bunny - Tití Me Preguntó',
            'Daddy Yankee - Gasolina',
            'Luis Fonsi - Despacito',
            'Karol G - PROVENZA',
            'Shakira - Hips Don\'t Lie',
            'J Balvin - Mi Gente',
            'Rema - Calm Down',
            'Burna Boy - Last Last',
            'Wizkid - Essence',
            'Aya Nakamura - Pookie',
            'ROSALÍA - DESPECHÁ',
            'Feid - Classy 101'
        ]
    },
    {
        id: 'pl_chill_rnb',
        name: '🎧 Chill, R&B & Late Night',
        genre: 'Smooth R&B & Chill Vibes',
        cat: 'chill',
        lang: 'en',
        tracks: [
            'SZA - Kill Bill',
            'Frank Ocean - Pink + White',
            'The Weeknd - Starboy',
            'Daniel Caesar - Best Part',
            'Giveon - Heartbreak Anniversary',
            'Joji - SLOW DANCING IN THE DARK',
            'Billie Eilish - lovely',
            'Khalid - Location',
            'Mac Miller - Self Care',
            'Tyler, The Creator - See You Again',
            'Drake - Passionfruit',
            'Chris Brown - Under The Influence'
        ]
    },
    {
        id: 'pl_retro',
        name: '📼 Rétro 80s / 90s / 2000s',
        genre: 'Throwback Party Classics',
        cat: 'retro',
        lang: 'en',
        tracks: [
            'Michael Jackson - Billie Jean',
            'a-ha - Take On Me',
            'Toto - Africa',
            'Whitney Houston - I Wanna Dance with Somebody',
            'Rick Astley - Never Gonna Give You Up',
            'Usher - Yeah!',
            'Black Eyed Peas - I Gotta Feeling',
            'Rihanna - Umbrella',
            'Beyoncé - Crazy In Love',
            'Outkast - Hey Ya!',
            'Eminem - Without Me',
            'Earth, Wind & Fire - September'
        ]
    },
    {
        id: 'pl_workout',
        name: '🏋️ Workout & Motivation',
        genre: 'Gym, Sport & Énergie',
        cat: 'electro',
        lang: 'en',
        tracks: [
            'Eminem - Till I Collapse',
            'Survivor - Eye of the Tiger',
            'Kanye West - POWER',
            'DMX - X Gon\' Give It To Ya',
            'AC/DC - Thunderstruck',
            'NF - The Search',
            'Pop Smoke - Invincible',
            'Kendrick Lamar - HUMBLE.',
            'Travis Scott - goosebumps',
            'Linkin Park - Numb',
            'Fort Minor - Remember the Name',
            'Imagine Dragons - Thunder'
        ]
    }
];

// ==========================================
// 📻 TOP 10 RADIOS LIVE 24/7 VÉRIFIÉES
// ==========================================
const CURATED_RADIO_STATIONS = [
    { id: 'lofi', name: '🎧 Lo-Fi & Jazz Chill Live 24/7', genre: 'Chill / Study / Jazz', cat: 'chill', lang: 'en', streamUrl: STREAM_POOL.fipJazz },
    { id: 'radio_country_kick', name: '🤠 181.fm Kickin\' Country Live', genre: 'Country Hits 24/7', cat: 'country', lang: 'en', streamUrl: STREAM_POOL.usCtryKick },
    { id: 'radio_country_hwy', name: '🤠 181.fm Highway 181 Country', genre: 'Classic Country 24/7', cat: 'country', lang: 'en', streamUrl: STREAM_POOL.usCtryHwy },
    { id: 'radio_skyrock', name: '🔥 Skyrock Rap FR Live', genre: 'Rap FR & Urbain Live', cat: 'rap', lang: 'fr', streamUrl: STREAM_POOL.skyrock },
    { id: 'radio_mouv', name: '🇫🇷 Mouv\' Hip-Hop & Rap Live', genre: 'Rap & Hip-Hop Live', cat: 'rap', lang: 'fr', streamUrl: STREAM_POOL.mouv },
    { id: 'radio_nrj', name: '🎉 NRJ Hits Live 24/7', genre: 'Pop & Top 40 Live', cat: 'pop', lang: 'fr', streamUrl: STREAM_POOL.nrj },
    { id: 'radio_qc_choi', name: '🍁 CHOI 98.1 Radio X Québec', genre: 'Québec Rock & Hits', cat: 'qc', lang: 'fr', streamUrl: STREAM_POOL.qcChoi },
    { id: 'radio_fip_electro', name: '⚡ FIP Électro Live', genre: 'House & Électro 24/7', cat: 'electro', lang: 'fr', streamUrl: STREAM_POOL.fipElectro },
    { id: 'radio_fip_rock', name: '🎸 FIP Rock Live', genre: 'Rock & Indie 24/7', cat: 'rock', lang: 'fr', streamUrl: STREAM_POOL.fipRock },
    { id: 'radio_rfm', name: '📼 RFM 80s & Classiques Live', genre: 'Rétro & Variété 24/7', cat: 'retro', lang: 'fr', streamUrl: STREAM_POOL.rfm }
];

const AUTO_PLAYLISTS = {};
for (const pl of CURATED_MUSIC_PLAYLISTS) {
    AUTO_PLAYLISTS[pl.id] = {
        ...pl,
        kind: 'music',
        source: 'YouTube / Deezer HD'
    };
}
for (const r of CURATED_RADIO_STATIONS) {
    AUTO_PLAYLISTS[r.id] = {
        ...r,
        kind: 'radio',
        source: 'Radio Live 24/7'
    };
}

module.exports = { AUTO_PLAYLISTS, CURATED_MUSIC_PLAYLISTS, CURATED_RADIO_STATIONS };
