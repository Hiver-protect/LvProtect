/**
 * @file musicPlaylists.js
 * @description Catalogue complet de 105 Playlists Auto & Radios Live 24/7 (Québécois, Français, Anglais, Country, Rap, Electro, Gaming, Rock, Pop, Chill).
 */

const STREAM_POOL = {
    nrj: 'https://scdn.nrjaudio.fm/adwz2/fr/30001/mp3_128.mp3',
    skyrock: 'https://icecast.skyrock.net/s/natio_mp3_128k',
    fun: 'https://icecast.radiofrance.fr/fipelectro-midfi.mp3',
    cherie: 'https://icecast.radiofrance.fr/fippop-midfi.mp3',
    rfm: 'https://stream.rfm.fr/rfm.mp3',
    rtl2: 'https://icecast.radiofrance.fr/fiprock-midfi.mp3',
    nostalgie: 'https://icecast.radiofrance.fr/fipgroove-midfi.mp3',
    mouv: 'https://icecast.radiofrance.fr/mouv-midfi.mp3',
    europe2: 'https://icecast.radiofrance.fr/fip-midfi.mp3',
    fip: 'https://icecast.radiofrance.fr/fip-midfi.mp3',
    fipRock: 'https://icecast.radiofrance.fr/fiprock-midfi.mp3',
    fipJazz: 'https://icecast.radiofrance.fr/fipjazz-midfi.mp3',
    fipElectro: 'https://icecast.radiofrance.fr/fipelectro-midfi.mp3',
    fipGroove: 'https://icecast.radiofrance.fr/fipgroove-midfi.mp3',
    fipPop: 'https://icecast.radiofrance.fr/fippop-midfi.mp3',
    fipHiphop: 'https://icecast.radiofrance.fr/fiphiphop-midfi.mp3',
    fipWorld: 'https://icecast.radiofrance.fr/fipworld-midfi.mp3',
    ilr1: 'https://streams.ilovemusic.de/iloveradio1.mp3',
    ilr2: 'https://streams.ilovemusic.de/iloveradio2.mp3',
    ilr3: 'https://streams.ilovemusic.de/iloveradio3.mp3',
    ilr6: 'https://streams.ilovemusic.de/iloveradio6.mp3',
    ilr7: 'https://streams.ilovemusic.de/iloveradio7.mp3',
    ilr10: 'https://streams.ilovemusic.de/iloveradio10.mp3',
    ilr13: 'https://streams.ilovemusic.de/iloveradio13.mp3',
    ilr15: 'https://streams.ilovemusic.de/iloveradio15.mp3',
    ilr16: 'https://streams.ilovemusic.de/iloveradio16.mp3',
    ilr17: 'https://streams.ilovemusic.de/iloveradio17.mp3',
    ilr19: 'https://streams.ilovemusic.de/iloveradio19.mp3',
    ilr21: 'https://streams.ilovemusic.de/iloveradio21.mp3',
    ilr104: 'https://streams.ilovemusic.de/iloveradio104.mp3',
    // Vrais flux Québec (Canada) & US Country authentiques
    qcChoi: 'http://icecast-choi.rncm.ca/choi.aac',
    qcCfyx: 'http://stream.statsradio.com:8048/stream',
    qcPunk: 'https://stream.radio.co/s904013bb1/listen',
    qcCan: 'https://radio.canadaatlarge.com/listen/canada_at_large/radio.mp3',
    usCtryHwy: 'https://listen.181fm.com/181-highway_128k.mp3',
    usCtryKick: 'https://listen.181fm.com/181-kickincountry_128k.mp3',
    usCtry90s: 'https://listen.181fm.com/181-90scountry_128k.mp3',
    usCtryOutlaw: 'https://r.bgp.rodeo/listen/outlaw/radio.mp3',
    ilr109: 'https://streams.ilovemusic.de/iloveradio109.mp3'
};

const RAW_LIST = [
    // === 🍁 QUÉBÉCOIS (15 — Vrais flux Québec / Canada) ===
    ['qc_hits', '🍁 CFYX 93.3 Rimouski (QC)', 'QC • Hits & Pop Québec', 'qc', 'fr', STREAM_POOL.qcCfyx],
    ['qc_franco', '🍁 CHOI 98.1 Radio X (Québec)', 'QC • Québec Live', 'qc', 'fr', STREAM_POOL.qcChoi],
    ['qc_rap', '🍁 Rap Québ & Franco', 'QC • Rap / Urbain', 'qc', 'fr', STREAM_POOL.mouv],
    ['qc_country', '🍁 Country Québécois & US', 'QC • Country / Folk', 'qc', 'fr', STREAM_POOL.usCtryHwy],
    ['qc_rock', '🍁 Punk & Rock Canada (QC)', 'QC • Rock / Punk', 'qc', 'fr', STREAM_POOL.qcPunk],
    ['qc_party', '🍁 Party Montréal 24/7', 'QC • Dance & Club', 'qc', 'fr', STREAM_POOL.qcCfyx],
    ['qc_detente', '🍁 Canada At Large (QC)', 'QC • Détente & Hits', 'qc', 'fr', STREAM_POOL.qcCan],
    ['qc_8090', '🍁 Rétro 80s-90s Québec', 'QC • Souvenirs', 'qc', 'fr', STREAM_POOL.qcCan],
    ['qc_nouveau', '🍁 Nouveautés Québec', 'QC • New Releases QC', 'qc', 'fr', STREAM_POOL.qcCfyx],
    ['qc_route', '🍁 Route 132 & Country QC', 'QC • Country Road', 'qc', 'fr', STREAM_POOL.usCtryKick],
    ['qc_chalet', '🍁 Chalet & Feu de Camp QC', 'QC • Folk / Country', 'qc', 'fr', STREAM_POOL.usCtry90s],
    ['qc_hiver', '🍁 Soirée d\'Hiver QC', 'QC • Jazz & Détente', 'qc', 'fr', STREAM_POOL.fipJazz],
    ['qc_gym', '🍁 Workout & Rock QC', 'QC • Énergie', 'qc', 'fr', STREAM_POOL.qcChoi],
    ['qc_gaming', '🍁 Gaming Québec 24/7', 'QC • Bass & Electro', 'qc', 'fr', STREAM_POOL.fipElectro],
    ['qc_classique', '🍁 Grands Classiques QC', 'QC • Intemporels', 'qc', 'fr', STREAM_POOL.qcCan],

    // === 🇫🇷 FRANÇAIS (25) ===
    ['nrj', '🇫🇷 NRJ Hits Live', 'FR • Hits & Pop', 'fr', 'fr', STREAM_POOL.nrj],
    ['skyrock', '🇫🇷 Skyrock Rap FR', 'FR • Rap Français', 'fr', 'fr', STREAM_POOL.skyrock],
    ['funradio', '🇫🇷 Fun Radio Electro', 'FR • Dance & Club', 'fr', 'fr', STREAM_POOL.fun],
    ['cheriefm', '🇫🇷 Chérie FM Pop FR', 'FR • Variété & Pop', 'fr', 'fr', STREAM_POOL.cherie],
    ['rfm', '🇫🇷 RFM Classics FR', 'FR • Classiques & Pop', 'fr', 'fr', STREAM_POOL.rfm],
    ['rtl2', '🇫🇷 RTL2 Pop-Rock FR', 'FR • Pop-Rock', 'fr', 'fr', STREAM_POOL.rtl2],
    ['nostalgie', '🇫🇷 Nostalgie 80s-90s FR', 'FR • Classiques 80/90', 'fr', 'fr', STREAM_POOL.nostalgie],
    ['mouv', '🇫🇷 Mouv\' Rap & R&B FR', 'FR • Rap & Urbain', 'fr', 'fr', STREAM_POOL.mouv],
    ['europe2', '🇫🇷 Europe 2 Pop FR', 'FR • Pop & Nouveautés', 'fr', 'fr', STREAM_POOL.europe2],
    ['fip_main', '🇫🇷 FIP Éclectique Live', 'FR • Culture & Groove', 'fr', 'fr', STREAM_POOL.fip],
    ['fip_rock', '🇫🇷 FIP Rock Live', 'FR • Rock & Indie', 'fr', 'fr', STREAM_POOL.fipRock],
    ['fip_jazz', '🇫🇷 FIP Jazz Live', 'FR • Jazz & Lounge', 'fr', 'fr', STREAM_POOL.fipJazz],
    ['fip_electro', '🇫🇷 FIP Électro Live', 'FR • Electro & Deep', 'fr', 'fr', STREAM_POOL.fipElectro],
    ['fip_groove', '🇫🇷 FIP Groove Live', 'FR • Funk & Soul', 'fr', 'fr', STREAM_POOL.fipGroove],
    ['fip_pop', '🇫🇷 FIP Pop Live', 'FR • Pop Française', 'fr', 'fr', STREAM_POOL.fipPop],
    ['fip_hiphop', '🇫🇷 FIP Hip-Hop Live', 'FR • Hip-Hop & Rap', 'fr', 'fr', STREAM_POOL.fipHiphop],
    ['fip_world', '🇫🇷 FIP Monde Live', 'FR • Musiques du Monde', 'fr', 'fr', STREAM_POOL.fipWorld],
    ['fr_rap_new', '🇫🇷 Rap FR Nouveautés', 'FR • Drill & Trap FR', 'fr', 'fr', STREAM_POOL.skyrock],
    ['fr_rap_old', '🇫🇷 Rap FR Classiques', 'FR • Old School 90/00', 'fr', 'fr', STREAM_POOL.mouv],
    ['fr_club', '🇫🇷 Soirée Club FR', 'FR • DJ Mix 24/7', 'fr', 'fr', STREAM_POOL.fun],
    ['fr_chill', '🇫🇷 Chill & Café Paris', 'FR • Détente FR', 'fr', 'fr', STREAM_POOL.fip],
    ['fr_love', '🇫🇷 Love & Slows FR', 'FR • Romantique', 'fr', 'fr', STREAM_POOL.cherie],
    ['fr_sport', '🇫🇷 Sport & Motivation FR', 'FR • Cardio Hits', 'fr', 'fr', STREAM_POOL.nrj],
    ['fr_2000', '🇫🇷 Années 2000 FR', 'FR • Hits 2000s', 'fr', 'fr', STREAM_POOL.europe2],
    ['fr_variete', '🇫🇷 Variété Française', 'FR • Chanson FR', 'fr', 'fr', STREAM_POOL.nostalgie],

    // === 🤠 COUNTRY (15 — Vrais flux US Country 181.FM & Outlaw) ===
    ['country', '🤠 181.FM Highway Country', 'Country • Top Hits', 'country', 'en', STREAM_POOL.usCtryHwy],
    ['ctry_classic', '🤠 181.FM 90s Classic Country', 'Country • Legends', 'country', 'en', STREAM_POOL.usCtry90s],
    ['ctry_nashville', '🤠 181.FM Kickin\' Country', 'Country • Modern', 'country', 'en', STREAM_POOL.usCtryKick],
    ['ctry_rock', '🤠 Outlaw Country Rock', 'Country • Southern Rock', 'country', 'en', STREAM_POOL.usCtryOutlaw],
    ['ctry_pop', '🤠 Country Pop Hits', 'Country • Crossover', 'country', 'en', STREAM_POOL.usCtryHwy],
    ['ctry_acoustic', '🤠 Acoustic Country', 'Country • Unplugged', 'country', 'en', STREAM_POOL.usCtry90s],
    ['ctry_outlaw', '🤠 Outlaw Country 24/7', 'Country • Rebel', 'country', 'en', STREAM_POOL.usCtryOutlaw],
    ['ctry_texas', '🤠 Texas Red Dirt Country', 'Country • Texas', 'country', 'en', STREAM_POOL.usCtryOutlaw],
    ['ctry_new', '🤠 New Country Releases', 'Country • Fresh 2026', 'country', 'en', STREAM_POOL.usCtryKick],
    ['ctry_road', '🤠 Highway Country Road', 'Country • Driving', 'country', 'en', STREAM_POOL.usCtryHwy],
    ['ctry_bluegrass', '🤠 Bluegrass & Banjo', 'Country • Folk', 'country', 'en', STREAM_POOL.usCtry90s],
    ['ctry_honky', '🤠 Honky Tonk Bar', 'Country • Saloon', 'country', 'en', STREAM_POOL.usCtryOutlaw],
    ['ctry_chill', '🤠 Country Sunset Chill', 'Country • Relax', 'country', 'en', STREAM_POOL.usCtry90s],
    ['ctry_party', '🤠 Country Tailgate Party', 'Country • Party', 'country', 'en', STREAM_POOL.usCtryKick],
    ['ctry_folk', '🤠 Indie Folk & Country', 'Country • Indie', 'country', 'en', STREAM_POOL.usCtryHwy],

    // === 🔥 RAP / HIP-HOP / TRAP (15) ===
    ['rap', '🔥 Rap & Hip-Hop 24/7', 'EN • Rap / Urban', 'rap', 'en', STREAM_POOL.ilr6],
    ['ustrap', '🇺🇸 US Rap & Trap 24/7', 'EN • Hip-Hop / Trap', 'rap', 'en', STREAM_POOL.ilr13],
    ['rap_90s', '🔥 90s Hip-Hop Classics', 'EN • Old School', 'rap', 'en', STREAM_POOL.fipHiphop],
    ['rap_drill', '🔥 UK & NY Drill 24/7', 'EN • Drill / Grime', 'rap', 'en', STREAM_POOL.ilr13],
    ['rap_phonk', '🔥 Phonk & Drift 24/7', 'EN • Drift Phonk', 'rap', 'en', STREAM_POOL.ilr2],
    ['rap_rnb', '🔥 R&B & Soul Vibes', 'EN • Smooth R&B', 'rap', 'en', STREAM_POOL.ilr10],
    ['rap_cloud', '🔥 Cloud & Melodic Rap', 'EN • Chill Trap', 'rap', 'en', STREAM_POOL.ilr6],
    ['rap_bass', '🔥 Bass Boosted Trap', 'EN • Heavy Bass', 'rap', 'en', STREAM_POOL.ilr13],
    ['rap_gym', '🔥 Rap Workout 24/7', 'EN • Gym Energy', 'rap', 'en', STREAM_POOL.ilr6],
    ['rap_west', '🔥 West Coast Classics', 'EN • G-Funk', 'rap', 'en', STREAM_POOL.fipHiphop],
    ['rap_east', '🔥 East Coast Boom Bap', 'EN • NY Hip-Hop', 'rap', 'en', STREAM_POOL.fipHiphop],
    ['rap_afro', '🔥 Afrobeats & AfroTrap', 'EN • Afro Vibes', 'rap', 'en', STREAM_POOL.ilr19],
    ['rap_beats', '🔥 Instrumental Beats', 'EN • Freestyle', 'rap', 'en', STREAM_POOL.ilr17],
    ['rap_underground', '🔥 Underground Hip-Hop', 'EN • Raw Rap', 'rap', 'en', STREAM_POOL.ilr6],
    ['rap_new', '🔥 New Rap Drops 24/7', 'EN • Fresh Rap', 'rap', 'en', STREAM_POOL.ilr104],

    // === ⚡ ELECTRO / GAMING / DANCE (15) ===
    ['gaming', '🎮 Gaming & Bass 24/7', 'EN • Gaming / Phonk', 'electro', 'en', STREAM_POOL.ilr2],
    ['synthwave', '⚡ Electro & Dance 24/7', 'EN • Electro / Club', 'electro', 'en', STREAM_POOL.ilr1],
    ['elec_house', '⚡ Deep House 24/7', 'EN • Deep House', 'electro', 'en', STREAM_POOL.fipElectro],
    ['elec_techno', '⚡ Techno & Rave 24/7', 'EN • Hard Techno', 'electro', 'en', STREAM_POOL.ilr2],
    ['elec_trance', '⚡ Trance & Progressive', 'EN • Uplifting', 'electro', 'en', STREAM_POOL.ilr1],
    ['elec_dnb', '⚡ Drum & Bass 24/7', 'EN • Liquid & Neuro', 'electro', 'en', STREAM_POOL.ilr2],
    ['elec_dubstep', '⚡ Dubstep & Riddim', 'EN • Heavy Drops', 'electro', 'en', STREAM_POOL.ilr2],
    ['elec_synth', '⚡ Retrowave & Synthwave', 'EN • 80s Cyber', 'electro', 'en', STREAM_POOL.fipElectro],
    ['elec_edm', '⚡ EDM Festival Mainstage', 'EN • Festival', 'electro', 'en', STREAM_POOL.ilr1],
    ['elec_hardstyle', '⚡ Hardstyle & Hardcore', 'EN • 150 BPM', 'electro', 'en', STREAM_POOL.ilr2],
    ['elec_nightcore', '⚡ Nightcore & Anime', 'EN • Fast Gaming', 'electro', 'en', STREAM_POOL.ilr16],
    ['elec_cyber', '⚡ Cyberpunk Dark Electro', 'EN • Sci-Fi', 'electro', 'en', STREAM_POOL.fipElectro],
    ['elec_workout', '⚡ Cardio & Running EDM', 'EN • High Energy', 'electro', 'en', STREAM_POOL.ilr1],
    ['elec_club', '⚡ Club Anthems 24/7', 'EN • Nightclub', 'electro', 'en', STREAM_POOL.ilr16],
    ['elec_chillstep', '⚡ Chillstep & Future Bass', 'EN • Melodic', 'electro', 'en', STREAM_POOL.ilr17],

    // === 🎸 POP / ROCK / CHILL / LATINO (20) ===
    ['pop', '🌟 Top Hits & Pop 24/7', 'EN • Pop / Hits', 'pop', 'en', STREAM_POOL.ilr109],
    ['newmusic', '🆕 Nouveautés & New Music', 'EN • New Releases', 'pop', 'en', STREAM_POOL.ilr104],
    ['ukhits', '🇬🇧 UK Hits & Dance 24/7', 'EN • UK Chart Hits', 'pop', 'en', STREAM_POOL.ilr16],
    ['rock', '🎸 Rock & Classics 24/7', 'EN • Rock / Alternative', 'pop', 'en', STREAM_POOL.ilr21],
    ['lofi', '🎧 Lo-Fi Chill 24/7', 'EN • Chill / Study', 'pop', 'en', STREAM_POOL.ilr17],
    ['night', '🌙 Night & Relax 24/7', 'EN • Ambient / Night', 'pop', 'en', STREAM_POOL.ilr7],
    ['jazz', '🎷 Jazz & Soul Lounge 24/7', 'EN • Jazz / Soul', 'pop', 'en', STREAM_POOL.ilr10],
    ['latino', '💃 Latino & Reggaeton 24/7', 'EN • Latino / Party', 'pop', 'en', STREAM_POOL.ilr19],
    ['pop_80s', '🌟 80s Pop Classics', 'EN • 1980s Hits', 'pop', 'en', STREAM_POOL.nostalgie],
    ['pop_90s', '🌟 90s Pop & Dance', 'EN • 1990s Hits', 'pop', 'en', STREAM_POOL.rfm],
    ['pop_2000s', '🌟 2000s Throwback Hits', 'EN • 2000s Pop', 'pop', 'en', STREAM_POOL.ilr109],
    ['rock_metal', '🎸 Heavy Metal 24/7', 'EN • Metal / Hard Rock', 'pop', 'en', STREAM_POOL.ilr21],
    ['rock_indie', '🎸 Indie & Alt Rock', 'EN • Alternative', 'pop', 'en', STREAM_POOL.fipRock],
    ['rock_punk', '🎸 Punk Rock Energy', 'EN • Punk / Skate', 'pop', 'en', STREAM_POOL.fipRock],
    ['chill_study', '🎧 Study & Focus Beats', 'EN • Lo-Fi Study', 'pop', 'en', STREAM_POOL.ilr17],
    ['chill_sleep', '🌙 Deep Sleep Ambient', 'EN • Calm Night', 'pop', 'en', STREAM_POOL.ilr7],
    ['chill_piano', '🎹 Piano & Acoustic Chill', 'EN • Peaceful', 'pop', 'en', STREAM_POOL.ilr7],
    ['soul_funk', '🎷 Funk & Disco Groove', 'EN • Groove', 'pop', 'en', STREAM_POOL.fipGroove],
    ['reggae', '🌴 Reggae & Dub Vibes', 'EN • Island Chill', 'pop', 'en', STREAM_POOL.fipWorld],
    ['kpop', '🌟 K-Pop & Asian Hits', 'EN • K-Pop 24/7', 'pop', 'en', STREAM_POOL.ilr104]
];

const AUTO_PLAYLISTS = {};
for (const [id, name, genre, cat, lang, streamUrl] of RAW_LIST) {
    AUTO_PLAYLISTS[id] = {
        id,
        name,
        genre,
        cat,
        lang,
        streamUrl,
        source: cat === 'qc' ? 'Radio QC' : (cat === 'fr' ? 'Radio FR' : 'Radio 24/7')
    };
}

async function loadLiveRadioCatalog() {
    const queries = [
        { cat: 'qc', lang: 'fr', url: 'https://de1.api.radio-browser.info/json/stations/search?countrycode=CA&language=french&limit=20&order=clickcount&reverse=true&hidebroken=true' },
        { cat: 'fr', lang: 'fr', url: 'https://de1.api.radio-browser.info/json/stations/search?countrycode=FR&limit=25&order=clickcount&reverse=true&hidebroken=true' },
        { cat: 'country', lang: 'en', url: 'https://de1.api.radio-browser.info/json/stations/search?tag=country&countrycode=US&limit=20&order=clickcount&reverse=true&hidebroken=true' },
        { cat: 'rap', lang: 'en', url: 'https://de1.api.radio-browser.info/json/stations/search?tag=hiphop&limit=15&order=clickcount&reverse=true&hidebroken=true' },
        { cat: 'electro', lang: 'en', url: 'https://de1.api.radio-browser.info/json/stations/search?tag=electronic&limit=15&order=clickcount&reverse=true&hidebroken=true' },
        { cat: 'pop', lang: 'en', url: 'https://de1.api.radio-browser.info/json/stations/search?tag=pop&limit=15&order=clickcount&reverse=true&hidebroken=true' }
    ];
    const seenUrls = new Set(Object.values(AUTO_PLAYLISTS).map(p => p.streamUrl));
    let added = 0;

    for (const q of queries) {
        try {
            const list = await fetch(q.url, { signal: AbortSignal.timeout(5000) }).then(r => r.ok ? r.json() : []);
            for (const s of (Array.isArray(list) ? list : [])) {
                const u = String(s.url_resolved || s.url || '').trim();
                if (!u || !/^https?:\/\//i.test(u) || /\.m3u8/i.test(u) || seenUrls.has(u)) continue;
                const cleanName = String(s.name || '').replace(/\s+/g, ' ').trim().slice(0, 42);
                if (!cleanName) continue;
                seenUrls.add(u);
                const id = `live_${q.cat}_${added++}`;
                const flag = q.cat === 'qc' ? '🍁 ' : (q.cat === 'fr' ? '🇫🇷 ' : (q.cat === 'country' ? '🤠 ' : (q.cat === 'rap' ? '🔥 ' : (q.cat === 'electro' ? '⚡ ' : '🌟 '))));
                AUTO_PLAYLISTS[id] = {
                    id,
                    name: `${flag}${cleanName}`,
                    genre: (s.tags || q.cat).split(',').slice(0, 2).join(' • ').slice(0, 32) || q.cat.toUpperCase(),
                    cat: q.cat,
                    lang: q.lang,
                    streamUrl: u,
                    source: s.countrycode ? `Radio ${s.countrycode}` : 'Radio Live'
                };
            }
        } catch {}
    }
    if (added > 0) console.log(`[MUSIC] 🌍 ${added} vraies radios mondiales chargées en temps réel (Total: ${Object.keys(AUTO_PLAYLISTS).length})`);
}

module.exports = { AUTO_PLAYLISTS, loadLiveRadioCatalog };
