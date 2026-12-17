import {secondary} from './secondary.js';

export const featured = ['rajasthan','goa','kerala','maharashtra','uttarakhand','himachal-pradesh','jammu-and-kashmir'];
const wedding = (zone,setting,card,blurb,photo,motif,chapters) => ({zone,setting,card,blurb,photo,motif,chapters});
export const stories = {
 ...Object.fromEntries(Object.entries(secondary).map(([slug,story])=>[slug,{...story,photo:'regions/'+slug}])),
 rajasthan:wedding('Western India','Royal Jodhpur','rajasthan-gallery','Choose a palace wedding in Jodhpur, a pink sandstone courtyard in Jaipur or an intimate ceremony in the Thar Desert.','royal','royal-roses',[
  ['Your royal welcome.','As the sun leaves the palace walls, two families take their seats on either side of a path of roses.'],
  ['A walk through roses.','The first notes of the shehnai carry across the courtyard. You walk in together, under a canopy of flowers.'],
  ['The palace at dusk.','Your mandap frames the last of the evening sky. There is a seat in the first row for everyone who brought you here.']]),
 goa:wedding('Western coast','South Goa beach','goa-gallery','Follow the tide to a flower-draped mandap on the sand, with the Arabian Sea catching the last light behind you.','beach','sunset-surf',[
  ['Follow the shoreline.','The tide traces a line in the sand just beyond your mandap. The sun is still warm on your shoulders.'],
  ['Silk in the sea breeze.','A little wind catches the drapes. Through the flowers, the water turns copper.'],
  ['Vows at sunset.','You can hear the sea between each promise. The last light rests on the empty aisle behind you.']]),
 kerala:wedding('Southern India','Alappuzha backwaters','kerala-gallery','Come aboard a woven-roof houseboat. Beyond the jasmine canopy, the palms drift slowly past your wedding deck.','boat','backwater-boat',[
  ['Across the backwaters.','The bank slips away. A palm-lined channel opens around a wedding deck just above the water.'],
  ['Aboard the kettuvallam.','Step under the woven roof of the houseboat. Jasmine and ivory fabric edge the little open deck.'],
  ['A floating ceremony.','Your loved ones gather close. The boat rocks gently as the vows begin.']]),
 maharashtra:wedding('Western India','A Marathi courtyard','maharashtra-gallery','In a Marathi ceremony, a cloth called the antarpat holds the anticipation of a first look.','wada','antarpat',[
  ['Before the first look.','An embroidered cloth hangs between you. Your families stand close enough to hear the blessing verses.'],
  ['The antarpat lifts.','As the mangalashtaka verses reach their close, the cloth lifts and you see one another.'],
  ['Face to face.','Garlands in hand, the two of you finally meet each other’s gaze.']]),
 uttarakhand:wedding('The Himalayas','A temple courtyard','uttarakhand-gallery','Take the stone path toward a flower-lined temple courtyard in Devbhoomi, with high peaks beyond the roof.','valley-temple','temple-bell',[
  ['The stone approach.','The hills open onto a stone courtyard. Beyond its flower-draped entrance, a snow ridge catches the light.'],
  ['Beneath the bell.','Pass under the bronze bell as the garlands beside the doorway stir.'],
  ['A mountain blessing.','Your families gather at the threshold. Take a breath before the ceremony begins.']]),
 'himachal-pradesh':wedding('The Himalayas','Himalayan meadow','himachal-gallery','Stand beneath a flower canopy on a meadow above the valley. Behind you, the sun catches a wall of snowy peaks.','valley','cedar-light',[
  ['Through the cedars.','Come through the shade of the trees. The mountains appear between the dark trunks.'],
  ['A valley in bloom.','The valley drops away behind the mandap. The front row has a view of you both against the peaks.'],
  ['Beneath the snow line.','The first light reaches the ridge as your guests draw their chairs close.']]),
 'jammu-and-kashmir':wedding('Northern India','A Kashmir lakeside garden','kashmir-gallery','Stand under a chinar tree beside the lake. The pavilion lights come on as the mountains turn blue.','lake','chinar-lake',[
  ['Into the chinar garden.','Enter the lakeside garden beneath broad leaves. Across the water, the far ridge fades into blue.'],
  ['Light on the lake.','The first lamps appear along the pavilion. Their reflections tremble just below you.'],
  ['A promise at blue hour.','The light in the garden now comes from the lanterns. A quiet table waits for the two families.']])
};
export const rajasthanSettings = {
 jodhpur: stories.rajasthan,
 jaipur:{...stories.rajasthan,setting:'Jaipur courtyard',photo:'jaipur-courtyard',motif:'pink-arch',chapters:[
 ['Through the pink arch.','Step from the shade of a carved sandstone arch into a rose-lined courtyard.'],
 ['A passage of flowers.','The aisle curves past garlands and shaded balconies. Your families can see you from both sides.'],
 ['A courtyard of your own.','Beneath the canopy, the palace walls catch the last light in shades of pink.']]},
 desert:{...stories.rajasthan,setting:'Thar Desert wedding',photo:'dunes',motif:'desert-wind',chapters:[
 ['Beyond the dunes.','The last dune gives way to a red canopy, lanterns and a stretch of open sky.'],
 ['Silk over sand.','Warm air lifts the edge of the drape. The aisle is marked by little pools of lantern light.'],
 ['Before the stars.','The sun sinks behind the dunes. You stand beneath crimson silk as the sand begins to cool.']]}
};
export const rituals=[
 {id:'mehndi',name:'Mehndi',translation:'A story drawn in henna',phase:'Before the wedding',copy:'An artist draws a trail of henna across a palm. While the paste dries, someone else holds the glass of water. For many families, those little acts of care are the beginning of the celebration.',alt:'An artist draws fine henna patterns on a hand.'},
 {id:'haldi',name:'Haldi',translation:'Blessings in turmeric',phase:'Before the wedding',copy:'Loved ones gently dab turmeric paste on the couple. There may be singing, a streak of yellow across a cheek and an aunt trying to keep her sari clean. The gesture offers a blessing for the days ahead.',alt:'Loved ones apply turmeric to a smiling couple.'},
 {id:'sangeet',name:'Sangeet',translation:'When the families find their rhythm',phase:'Before the wedding',copy:'Sangeet means music. At some celebrations, relatives rehearse a dance for weeks. At others, a family member starts an old song and everyone knows when to join in. Either version makes room for a new family voice.',alt:'Guests dance together by warm lights at a sangeet.'},
 {id:'ceremony',name:'The ceremony',translation:'Promises beside the fire',phase:'The wedding',copy:'In many Hindu ceremonies the couple makes vows in the presence of a sacred fire. Your officiant can explain the words, steps and rounds used in your tradition, so you understand what you are promising each other.',alt:'A couple sits before a ceremonial fire beneath a mandap.'},
 {id:'vidaai',name:'Vidaai',translation:'The farewell embrace',phase:'After the ceremony',copy:'In families that observe vidaai, the departure is marked by a goodbye to the bride’s family. Some couples keep a long embrace, a few private words or a moment with both families before they leave together.',alt:'A bride and a family elder embrace during the farewell.'},
 {id:'dinner',name:'The reception',translation:'A place at the same table',phase:'The celebration continues',copy:'The formal vows are over. Friends take the microphone, a favourite dish reaches the table, and the two families share their first evening with a new story in common.',alt:'Guests gather at a candlelit wedding dinner.'}
];
