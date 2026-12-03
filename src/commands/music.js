/**
 * @file music.js
 * @description Suite Musique & Radio 24/7 (Spotify/YouTube/URL + 6 playlists auto + synchro Dashboard Web).
 */

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getLanguage } = require('../modules/i18n');
const musicManager = require('../modules/musicManager');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('music')
        .setDescription('Lecteur Musique & Playlists 24/7 (Spotify, YouTube, Radios & Dashboard Live).')
        .setDescriptionLocalizations({
            'en-US': 'Music Player & 24/7 Playlists (Spotify, YouTube, Radios & Live Dashboard).',
            'en-GB': 'Music Player & 24/7 Playlists (Spotify, YouTube, Radios & Live Dashboard).'
        })
        .addSubcommand(sub =>
            sub.setName('play')
                .setDescription('Jouer une musique ou un lien (YouTube, Spotify, flux direct).')
                .setDescriptionLocalizations({ 'en-US': 'Play a track or URL (YouTube, Spotify, stream).', 'en-GB': 'Play a track or URL (YouTube, Spotify, stream).' })
                .addStringOption(opt =>
                    opt.setName('query')
                        .setDescription('Titre, lien Spotify, YouTube ou flux audio')
                        .setDescriptionLocalizations({ 'en-US': 'Title, Spotify/YouTube URL or stream', 'en-GB': 'Title, Spotify/YouTube URL or stream' })
                        .setRequired(true)
                )
        )
        .addSubcommand(sub =>
            sub.setName('playlist')
                .setDescription('Lancer une playlist Master 100% vraies musiques YouTube/Spotify ou Radio 24/7.')
                .setDescriptionLocalizations({ 'en-US': 'Start a 100% real YouTube/Spotify Master Playlist or 24/7 Radio.', 'en-GB': 'Start a 100% real YouTube/Spotify Master Playlist or 24/7 Radio.' })
                .addStringOption(opt =>
                    opt.setName('style')
                        .setDescription('Playlist Master (300 vrais hits) ou Radio Live 24/7')
                        .setDescriptionLocalizations({ 'en-US': 'Master Playlist (300 real hits) or 24/7 Live Radio', 'en-GB': 'Master Playlist (300 real hits) or 24/7 Live Radio' })
                        .setRequired(true)
                        .addChoices(
                            { name: '🍁 Québec Hits & Classiques (20 titres)', value: 'pl_qc_hits' },
                            { name: '🤠 Country Hits & Classiques (20 titres)', value: 'pl_country' },
                            { name: '🔥 Rap US & Trap Bangers (20 titres)', value: 'pl_rap_us' },
                            { name: '🇫🇷 Rap Français Top Hits (20 titres)', value: 'pl_rap_fr' },
                            { name: '🎉 Pop & Spotify Top Global (20 titres)', value: 'pl_pop_hits' },
                            { name: '⚡ Électro, EDM & Gaming (20 titres)', value: 'pl_electro_phonk' },
                            { name: '🎸 Rock & Métal Légendes (20 titres)', value: 'pl_rock_metal' },
                            { name: '🇫🇷 Variété & Classiques FR (20 titres)', value: 'pl_variete_fr' },
                            { name: '💃 Latino, Reggaeton & Afro (20 titres)', value: 'pl_latino_afro' },
                            { name: '🎧 Chill, R&B & Late Night (20 titres)', value: 'pl_chill_rnb' },
                            { name: '📼 Rétro 80s / 90s / 2000s (20 titres)', value: 'pl_retro' },
                            { name: '🏋️ Workout & Motivation (20 titres)', value: 'pl_workout' },
                            { name: '🌴 Deep House & Summer Club (20 titres)', value: 'pl_house_summer' },
                            { name: '🎮 Anime, Films & Gaming OST (20 titres)', value: 'pl_anime_gaming' },
                            { name: '☕ Lo-Fi, Acoustique & Focus (20 titres)', value: 'pl_lofi_study' },
                            { name: '📻 Lo-Fi & Jazz Live 24/7', value: 'lofi' },
                            { name: '📻 NRJ Hits Live 24/7', value: 'radio_nrj' },
                            { name: '📻 Skyrock Rap FR Live', value: 'radio_skyrock' },
                            { name: '📻 CHOI 98.1 Radio X Québec', value: 'radio_qc_choi' },
                            { name: '📻 181.fm Kickin\' Country Live', value: 'radio_country_kick' }
                        )
                )
        )
        .addSubcommand(sub =>
            sub.setName('pause')
                .setDescription('Mettre la musique en pause.')
                .setDescriptionLocalizations({ 'en-US': 'Pause playback.', 'en-GB': 'Pause playback.' })
        )
        .addSubcommand(sub =>
            sub.setName('resume')
                .setDescription('Reprendre la lecture.')
                .setDescriptionLocalizations({ 'en-US': 'Resume playback.', 'en-GB': 'Resume playback.' })
        )
        .addSubcommand(sub =>
            sub.setName('skip')
                .setDescription('Passer au titre suivant.')
                .setDescriptionLocalizations({ 'en-US': 'Skip to next track.', 'en-GB': 'Skip to next track.' })
        )
        .addSubcommand(sub =>
            sub.setName('stop')
                .setDescription('Arrêter la lecture (le bot reste en vocal si 24/7 actif).')
                .setDescriptionLocalizations({ 'en-US': 'Stop playback (stays in voice if 24/7 is on).', 'en-GB': 'Stop playback (stays in voice if 24/7 is on).' })
        )
        .addSubcommand(sub =>
            sub.setName('queue')
                .setDescription('Afficher la musique en cours et la file d\'attente.')
                .setDescriptionLocalizations({ 'en-US': 'Show current track and queue.', 'en-GB': 'Show current track and queue.' })
        )
        .addSubcommand(sub =>
            sub.setName('247')
                .setDescription('Activer ou désactiver le mode 24/7 permanent en vocal.')
                .setDescriptionLocalizations({ 'en-US': 'Toggle permanent 24/7 voice channel mode.', 'en-GB': 'Toggle permanent 24/7 voice channel mode.' })
        )
        .addSubcommand(sub =>
            sub.setName('leave')
                .setDescription('Déconnecter le bot du salon vocal.')
                .setDescriptionLocalizations({ 'en-US': 'Disconnect the bot from voice.', 'en-GB': 'Disconnect the bot from voice.' })
        ),

    async execute(interaction) {
        const isEn = getLanguage(interaction.guildId) === 'en';
        const sub = interaction.options.getSubcommand();
        const voiceChannel = interaction.member?.voice?.channel || null;

        if (sub === 'play') {
            await interaction.deferReply();
            const query = interaction.options.getString('query', true);
            const { track, importedCount } = await musicManager.enqueueOrPlay(interaction.guild, voiceChannel, query, interaction.user.username);
            const extra = importedCount > 1
                ? (isEn ? `\n📋 **${importedCount} tracks** imported from playlist!` : `\n📋 **${importedCount} titres** importés depuis la playlist !`)
                : '';
            const embed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle(`🎵 ${track.title}`)
                .setDescription((isEn ? `Source: **${track.source}** • 48kHz 1.0x • Synced live with Web Dashboard.` : `Source : **${track.source}** • 48kHz 1.0x • Synchronisé en direct avec le Dashboard Web.`) + extra)
                .setFooter({ text: `Demandé par ${interaction.user.username}` })
                .setTimestamp();
            if (track.artwork) embed.setThumbnail(track.artwork);
            return interaction.editReply({ embeds: [embed] });
        }

        if (sub === 'playlist') {
            await interaction.deferReply();
            const style = interaction.options.getString('style', true);
            const { playlist } = await musicManager.startAutoPlaylist(interaction.guild, voiceChannel, style, interaction.user.username);
            const countTxt = Array.isArray(playlist.tracks) && playlist.tracks.length
                ? (isEn ? ` (**${playlist.tracks.length} real hits**)` : ` (**${playlist.tracks.length} vrais hits**)`)
                : '';
            const embed = new EmbedBuilder()
                .setColor(0x2ECC71)
                .setTitle(`${playlist.name}`)
                .setDescription(isEn ? `Master Playlist **${playlist.genre}**${countTxt} playing in **24/7 mode** (48kHz 1.0x)!` : `Playlist Master **${playlist.genre}**${countTxt} lancée en **mode 24/7** (48kHz 1.0x) !`)
                .setTimestamp();
            return interaction.editReply({ embeds: [embed] });
        }

        if (sub === 'pause') {
            musicManager.pause(interaction.guildId);
            return interaction.reply({ content: isEn ? '⏸️ Playback paused.' : '⏸️ Lecture mise en pause.', ephemeral: true });
        }
        if (sub === 'resume') {
            musicManager.resume(interaction.guildId);
            return interaction.reply({ content: isEn ? '▶️ Playback resumed.' : '▶️ Lecture reprise.', ephemeral: true });
        }
        if (sub === 'skip') {
            musicManager.skip(interaction.guildId);
            return interaction.reply({ content: isEn ? '⏭️ Skipped!' : '⏭️ Titre suivant !', ephemeral: true });
        }
        if (sub === 'stop') {
            musicManager.stop(interaction.guildId);
            return interaction.reply({ content: isEn ? '⏹️ Playback stopped.' : '⏹️ Lecture arrêtée.', ephemeral: true });
        }
        if (sub === '247') {
            const st = musicManager.toggle247(interaction.guildId);
            return interaction.reply({
                content: st.mode247
                    ? (isEn ? '🟢 **24/7 Mode ENABLED** — Bot stays in voice permanently!' : '🟢 **Mode 24/7 ACTIVÉ** — Le bot reste en vocal en permanence !')
                    : (isEn ? '🔴 **24/7 Mode DISABLED**.' : '🔴 **Mode 24/7 DÉSACTIVÉ**.')
            });
        }
        if (sub === 'leave') {
            musicManager.leave(interaction.guildId);
            return interaction.reply({ content: isEn ? '🚪 Disconnected from voice channel.' : '🚪 Déconnecté du salon vocal.' });
        }

        const st = musicManager.getState(interaction.guildId);
        const embed = new EmbedBuilder()
            .setColor(0xED4245)
            .setTitle(isEn ? '🎵 Live Music Queue' : '🎵 Lecteur Musique & File d\'Attente')
            .setDescription(st.current
                ? `▶️ **${st.current.title}** (${st.current.source})\n${st.queue.length ? '\n**Suivants :**\n' + st.queue.map((t, i) => `\`${i + 1}.\` ${t.title}`).join('\n') : ''}`
                : (isEn ? 'Nothing playing right now. Use `/music playlist` or `/music play`!' : 'Aucune lecture en cours. Utilisez `/music playlist` ou `/music play` !'))
            .addFields(
                { name: '🎙️ Vocal', value: st.channelName ? `🔊 ${st.channelName}` : 'Déconnecté', inline: true },
                { name: '♾️ Mode 24/7', value: st.mode247 ? '🟢 ON' : '🔴 OFF', inline: true }
            )
            .setTimestamp();
        return interaction.reply({ embeds: [embed] });
    }
};
