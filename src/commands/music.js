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
                .setDescription('Lancer une playlist automatique 24/7 (Lo-Fi, Rap, Gaming, Electro, Pop, Night).')
                .setDescriptionLocalizations({ 'en-US': 'Start an auto 24/7 playlist (Lo-Fi, Rap, Gaming, Electro, Pop, Night).', 'en-GB': 'Start an auto 24/7 playlist (Lo-Fi, Rap, Gaming, Electro, Pop, Night).' })
                .addStringOption(opt =>
                    opt.setName('style')
                        .setDescription('Style de playlist 24/7')
                        .setDescriptionLocalizations({ 'en-US': '24/7 playlist style', 'en-GB': '24/7 playlist style' })
                        .setRequired(true)
                        .addChoices(
                            { name: '🎧 Lo-Fi Chill 24/7', value: 'lofi' },
                            { name: '🔥 Rap & Hip-Hop 24/7', value: 'rap' },
                            { name: '🎮 Gaming & Bass 24/7', value: 'gaming' },
                            { name: '⚡ Electro & Dance 24/7', value: 'synthwave' },
                            { name: '🌟 Top Hits & Pop 24/7', value: 'pop' },
                            { name: '🌙 Night & Relax 24/7', value: 'night' },
                            { name: '🆕 Nouveautés & New Music', value: 'newmusic' },
                            { name: '🤠 Country Hits 24/7', value: 'country' },
                            { name: '🎸 Rock & Classics 24/7', value: 'rock' },
                            { name: '📻 NRJ Hits Live', value: 'nrj' },
                            { name: '📻 Skyrock Rap FR', value: 'skyrock' },
                            { name: '📻 Fun Radio Electro', value: 'funradio' }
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
            const query = interaction.options.getString('query', true);
            const { track } = await musicManager.enqueueOrPlay(interaction.guild, voiceChannel, query, interaction.user.username);
            const embed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle(`🎵 ${track.title}`)
                .setDescription(isEn ? `Source: **${track.source}** • Synced live with Web Dashboard.` : `Source : **${track.source}** • Synchronisé en direct avec le Dashboard Web.`)
                .setFooter({ text: `Demandé par ${interaction.user.username}` })
                .setTimestamp();
            return interaction.reply({ embeds: [embed] });
        }

        if (sub === 'playlist') {
            const style = interaction.options.getString('style', true);
            const { playlist } = await musicManager.startAutoPlaylist(interaction.guild, voiceChannel, style, interaction.user.username);
            const embed = new EmbedBuilder()
                .setColor(0x2ECC71)
                .setTitle(`${playlist.name}`)
                .setDescription(isEn ? `Auto-Playlist **${playlist.genre}** playing in **24/7 mode**!` : `Playlist automatique **${playlist.genre}** lancée en **mode 24/7** !`)
                .setTimestamp();
            return interaction.reply({ embeds: [embed] });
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
