// Typing test scoring. WPM counts correctly typed characters (plus spaces) / 5 per minute, like most typing sites.
const WORDS = "the be of and a to in he have it that for they with as not on she at by this we you do but from or which one would all will there say who make when can more if no man out other so what time up go about than into could state only new year some take come these know see use get like then first any work now may such give over think most even find day also after way many must look before great back through long where much should well people down own just because good each those feel seem how high too place little world very still nation hand old life tell write become here show house both between need mean call develop under last right move thing general school never same another begin while number part turn real leave might want point form off child few small since against ask late home interest large person end open public follow during present without again hold govern around possible head consider word program problem however lead system set order eye plan run keep face fact group play stand increase early course change help line water light money story music night food city voice table green paper friend family power watch learn study happy quick river small heavy simple young short clear ready black white bring carry teach build start smile laugh dream travel garden window spring summer winter".split(" ");
function wordList(n, r = Math.random) { return [...Array(n)].map(() => WORDS[Math.floor(r() * WORDS.length)]); }
// typed: array of what the player entered per word; words: the targets.
function score(words, typed, seconds) {
  let correct = 0, total = 0;
  typed.forEach((t, i) => {
    const w = words[i] || ""; total += t.length + 1;
    for (let k = 0; k < t.length; k++) if (t[k] === w[k]) correct++;
    if (t === w) correct++;                                    // the space after a fully right word
  });
  return {wpm: Math.round(correct / 5 / (seconds / 60)), acc: total ? Math.round(correct / total * 100) : 100};
}
if (typeof module !== "undefined") module.exports = {WORDS, wordList, score};
