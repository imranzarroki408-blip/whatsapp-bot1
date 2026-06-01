const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const { spawn } = require('child_process');

const client = new Client({ authStrategy: new LocalAuth() });

client.on('qr', (qr) => {
    console.log('📱 امسح رمز QR باستخدام واتساب:');
    qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
    console.log('✅ البوت يعمل الآن!');
});

const activeStreams = {};

function startStream(chatId, streamName, streamUrl, streamKey) {
    const streamId = Date.now();
    const rtmpUrl = `rtmps://live-api-s.facebook.com:443/rtmp/${streamKey}`;
    
    const cmd = [
        "ffmpeg", "-re", "-i", streamUrl,
        "-c:v", "libx264", "-preset", "veryfast",
        "-b:v", "1000k", "-maxrate", "1000k", "-bufsize", "2000k",
        "-vf", "scale=854:480", "-r", "30",
        "-c:a", "aac", "-b:a", "128k",
        "-f", "flv", rtmpUrl
    ];
    
    const process = spawn(cmd[0], cmd.slice(1), { detached: true, stdio: 'ignore' });
    process.unref();
    
    activeStreams[streamId] = { process, name: streamName, chatId, startTime: new Date() };
    return streamId;
}

function stopStream(chatId, streamId = null) {
    let count = 0;
    for (const [id, stream] of Object.entries(activeStreams)) {
        if (stream.chatId === chatId && (streamId === null || id == streamId)) {
            try { stream.process.kill('SIGTERM'); } catch(e) {}
            delete activeStreams[id];
            count++;
        }
    }
    return count;
}

if (!global.userStates) global.userStates = {};
if (!global.userData) global.userData = {};

client.on('message', async (message) => {
    const chatId = message.from;
    const text = message.body;
    
    if (text === '/start' || text === 'بدء') {
        const menu = `✨ *IMRAN - VIP STREAMING* ✨\n\n┌─────────────────┐\n│ 1️⃣ بدء بث        │\n│ 2️⃣ إيقاف البث    │\n│ 3️⃣ بثوثي        │\n└─────────────────┘\n\n📝 أرسل رقم الخيار:`;
        await message.reply(menu);
        return;
    }
    
    if (text === '2' || text === '2️⃣') {
        const count = stopStream(chatId);
        await message.reply(`🛑 *تم إيقاف ${count} بث*`);
        return;
    }
    
    if (text === '3' || text === '3️⃣') {
        const userStreams = Object.entries(activeStreams).filter(([_, s]) => s.chatId === chatId);
        if (userStreams.length === 0) {
            await message.reply('📭 *لا يوجد بثوث حالياً*');
        } else {
            let msg = '🎥 *بثوثك الحالية*\n\n';
            for (const [id, s] of userStreams) {
                const duration = Math.floor((Date.now() - s.startTime) / 1000);
                const minutes = Math.floor(duration / 60);
                msg += `📺 *${s.name}*\n🆔 \`${id}\`\n⏱️ ${minutes} دقيقة\n━━━━━━━━━━━━━━━━\n`;
            }
            await message.reply(msg);
        }
        return;
    }
    
    if (text === '1' || text === '1️⃣') {
        global.userStates[chatId] = 'waiting_name';
        await message.reply('📝 *أرسل اسم البث:*');
        return;
    }
    
    if (global.userStates[chatId] === 'waiting_name') {
        global.userData[chatId] = { name: text };
        global.userStates[chatId] = 'waiting_url';
        await message.reply('🔗 *أرسل رابط البث (URL):*');
        return;
    }
    
    if (global.userStates[chatId] === 'waiting_url') {
        if (!text.startsWith('http')) {
            await message.reply('❌ الرابط غير صحيح!');
            return;
        }
        global.userData[chatId].url = text;
        global.userStates[chatId] = 'waiting_key';
        await message.reply('🔑 *أرسل مفتاح البث (Stream Key):*');
        return;
    }
    
    if (global.userStates[chatId] === 'waiting_key') {
        const streamId = startStream(chatId, global.userData[chatId].name, global.userData[chatId].url, text);
        await message.reply(`✅ *تم بدء البث!*\n🆔 معرف البث: \`${streamId}\``);
        delete global.userStates[chatId];
        delete global.userData[chatId];
        return;
    }
    
    await message.reply('❌ أمر غير معروف. أرسل /start');
});

client.initialize();