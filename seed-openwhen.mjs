// Seeds the shared "Open When..." library via Firestore REST using the CLI's
// owner OAuth token (bypasses security rules — server-side IAM path).
import fs from "node:fs"; import os from "node:os"; import path from "node:path";

const PROJECT = "mindready-asiad-2026";
const cfg = JSON.parse(fs.readFileSync(path.join(os.homedir(), ".config/configstore/firebase-tools.json"), "utf8"));
const CLIENT_ID = "563584335869-fgrhgmd47bqnekij5i8b5pr03ho849e6.apps.googleusercontent.com";
const CLIENT_SECRET = "j9iVZfS8kkCEFUPaAeJV0sAi";
async function token() {
  const b = new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, refresh_token: cfg.tokens.refresh_token, grant_type: "refresh_token" });
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: b });
  return (await r.json()).access_token;
}
const val = (v) =>
  typeof v === "boolean" ? { booleanValue: v } :
  typeof v === "number" ? { integerValue: String(v) } :
  { stringValue: String(v) };
const toFields = (o) => ({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, val(v)])) });

const BOXES = [
  { order: 1, situation: "you're nervous before a match", title: "Before you step out", icon: "🎯",
    message: "That flutter in your chest isn't fear — it's your body getting ready to perform. Champions feel it too. Take one slow breath in for four counts, hold for four, out for four. Your training lives in your body now; you don't have to force it. Trust the reps. You've earned this start line. Play YOUR game, one point at a time.",
    situationBm: "kau gemuruh sebelum perlawanan", titleBm: "Sebelum kau melangkah keluar",
    messageBm: "Debaran dalam dada tu bukan takut — badan kau tengah bersedia untuk beraksi. Juara pun rasa benda sama. Tarik nafas perlahan empat kiraan, tahan empat, hembus empat. Latihan kau dah ada dalam badan; kau tak perlu paksa. Percaya pada latihan kau. Kau layak berada di garisan permulaan ni. Main permainan KAU, satu mata pada satu masa." },
  { order: 2, situation: "you made a mistake or lost a point", title: "Reset in 10 seconds", icon: "🔄",
    message: "The last point is gone — it doesn't get to decide the next one. Elite athletes aren't the ones who never miss; they're the ones who recover fastest. Breathe out the error. Say your reset word. Fix your eyes on the next target. You are still exactly where you need to be. Next point starts now.",
    situationBm: "kau buat silap atau hilang mata", titleBm: "Reset dalam 10 saat",
    messageBm: "Mata tadi dah berlalu — ia tak berhak tentukan mata seterusnya. Atlet hebat bukan yang tak pernah silap; mereka yang paling cepat pulih. Hembus keluar kesilapan tu. Sebut perkataan reset kau. Fokus mata pada sasaran seterusnya. Kau masih tepat di tempat yang kau patut ada. Mata seterusnya bermula sekarang." },
  { order: 3, situation: "you doubt yourself", title: "Read this slowly", icon: "🛡️",
    message: "You wouldn't be here by accident. Someone selected you. You beat people to earn this spot. The voice saying 'you can't' is just noise under pressure — it is not the truth about your ability. List three things you've done well this week. That's the real evidence. You belong on this stage.",
    situationBm: "kau ragu pada diri sendiri", titleBm: "Baca ni perlahan-lahan",
    messageBm: "Kau ada di sini bukan secara kebetulan. Ada orang pilih kau. Kau kalahkan ramai orang untuk dapat tempat ni. Suara yang kata 'kau tak boleh' cuma bunyi bising bila tertekan — ia bukan kebenaran tentang kebolehan kau. Senaraikan tiga benda yang kau buat dengan baik minggu ni. Itu bukti sebenar. Kau layak berada di pentas ni." },
  { order: 4, situation: "you feel the weight of expectations", title: "Carry only your part", icon: "🏔️",
    message: "You cannot control the crowd, the ranking, the headlines, or what people back home hope for. You CAN control your effort, your attitude, and your next action. Put down everything outside your control — it was never yours to carry. Compete for the joy that made you start this sport. That's more than enough.",
    situationBm: "kau rasa beban harapan", titleBm: "Pikul bahagian kau saja",
    messageBm: "Kau tak boleh kawal penonton, ranking, tajuk berita, atau apa yang orang di kampung harapkan. Kau BOLEH kawal usaha kau, sikap kau, dan tindakan seterusnya. Letakkan semua yang di luar kawalan kau — ia memang bukan beban kau. Bertanding untuk keseronokan yang buatkan kau mula sukan ni. Itu dah lebih dari cukup." },
  { order: 5, situation: "you can't sleep the night before", title: "Rest counts too", icon: "🌙",
    message: "Even lying still with your eyes closed restores your body — sleep will come. Stop checking the clock. Breathe low into your belly and let each exhale get longer. Picture one perfect moment from your best-ever performance, in full detail. You've prepared. Your only job tonight is to rest, not to win. Tomorrow, you rise.",
    situationBm: "kau tak boleh tidur malam sebelum", titleBm: "Rehat pun penting",
    messageBm: "Walaupun baring diam dengan mata tertutup, badan kau tetap pulih — mengantuk akan datang. Berhenti tengok jam. Tarik nafas rendah ke perut dan biarkan setiap hembusan jadi lebih panjang. Bayangkan satu detik sempurna dari persembahan terbaik kau, penuh terperinci. Kau dah bersedia. Tugas kau malam ni cuma rehat, bukan menang. Esok, kau bangkit." },
  { order: 6, situation: "you feel homesick or alone", title: "You're carried, not alone", icon: "🧡",
    message: "Being far from home is hard, and missing people means you have people worth missing — that's a strength, not a weakness. Everyone who has ever cheered for you is with you when you compete. Message someone you love today. Then look around: your teammates are your family here. Reach out. You are held.",
    situationBm: "kau rindu rumah atau rasa sunyi", titleBm: "Kau disokong, tak keseorangan",
    messageBm: "Jauh dari rumah memang susah, dan rindukan orang bermakna kau ada orang yang berharga — itu kekuatan, bukan kelemahan. Semua orang yang pernah menyokong kau ada bersama kau bila kau bertanding. Hantar mesej pada orang yang kau sayang hari ni. Kemudian pandang sekeliling: rakan sepasukan kau keluarga kau di sini. Hubungi mereka. Kau disokong." },
  { order: 7, situation: "you're injured or in pain", title: "Be kind to your body", icon: "🩹",
    message: "Your body is talking to you — listen without panic. Tell your medical team the truth about how you feel; hiding pain helps no one. Your worth is not measured by pushing through damage. Rest is part of training, not the opposite of it. Focus on what you CAN do today, and let the professionals guide the rest.",
    situationBm: "kau cedera atau kesakitan", titleBm: "Berlembut dengan badan kau",
    messageBm: "Badan kau tengah bercakap dengan kau — dengar tanpa panik. Beritahu pasukan perubatan perkara sebenar tentang perasaan kau; sembunyikan sakit tak membantu sesiapa. Nilai kau bukan diukur dengan memaksa diri walaupun cedera. Rehat sebahagian dari latihan, bukan lawannya. Fokus pada apa yang kau BOLEH buat hari ni, dan biar pakar bimbing yang selebihnya." },
  { order: 8, situation: "you feel overwhelmed", title: "One thing at a time", icon: "🌊",
    message: "When everything feels like too much, shrink the world down. Name five things you can see, four you can hear, three you can touch, two you can smell, one you can taste. You're back in the present now. You don't have to solve everything — just do the very next small thing. Then the next. You've got this.",
    situationBm: "kau rasa terbeban", titleBm: "Satu benda pada satu masa",
    messageBm: "Bila semua terasa terlalu banyak, kecilkan dunia. Sebut lima benda yang kau nampak, empat yang kau dengar, tiga yang kau sentuh, dua yang kau bau, satu yang kau rasa. Kau dah kembali ke masa sekarang. Kau tak perlu selesaikan semua — buat benda kecil seterusnya saja. Kemudian yang seterusnya. Kau boleh." },
  { order: 9, situation: "you won or performed well", title: "Let yourself feel it", icon: "🏅",
    message: "Stop and actually feel this — you did that. Not luck, not chance: your work, your courage, your choices. Say thank you to the version of you that trained on the hard days. Celebrate fully, then note ONE thing you did well so you can repeat it. Enjoy this. You made it happen.",
    situationBm: "kau menang atau beraksi cemerlang", titleBm: "Biar diri kau rasa",
    messageBm: "Berhenti dan betul-betul rasa ni — kau yang buat. Bukan nasib, bukan kebetulan: kerja kau, keberanian kau, pilihan kau. Ucap terima kasih pada diri kau yang berlatih pada hari-hari susah. Raikan sepenuhnya, kemudian catat SATU benda yang kau buat dengan baik supaya kau boleh ulang. Nikmati ni. Kau yang jadikan ia berlaku." },
  { order: 10, situation: "you need to refocus mid-competition", title: "Snap back to now", icon: "⚡",
    message: "Feet on the ground. Shoulders down. One deep breath. Where should your eyes be right now? Put them there. Forget the score, the clock, the crowd — they don't play for you. Your only job is this rep, this rally, this breath. Trust it. Go.",
    situationBm: "kau perlu fokus semula tengah pertandingan", titleBm: "Kembali ke sekarang",
    messageBm: "Kaki di atas tanah. Bahu turun. Satu nafas dalam. Di mana mata kau patut berada sekarang? Letak di situ. Lupakan skor, jam, penonton — mereka tak main untuk kau. Tugas kau cuma rep ni, rali ni, nafas ni. Percaya. Pergi." },
];

const tok = await token();
const H = { Authorization: "Bearer " + tok, "Content-Type": "application/json" };
const base = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/openWhen`;
let ok = 0;
for (const b of BOXES) {
  const r = await fetch(`${base}/ow_${b.order}`, { method: "PATCH", headers: H, body: JSON.stringify(toFields({ ...b, active: true })) });
  if (r.status === 200) ok++; else console.log("box", b.order, r.status, (await r.text()).slice(0, 160));
}
console.log(`Seeded ${ok}/${BOXES.length} Open-When boxes.`);
