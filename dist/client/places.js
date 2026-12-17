import {stories,rajasthanSettings} from './stories.js';

// Each row pairs an existing landscape with a second locally imagined celebration.
const routes=[
['goa','South Goa','Sunset beach','Salcete','Garden villa','Step through green shutters into a courtyard shaded by bougainvillea.','Exchange garlands under the balcony while the sea flashes between the palms.','Have dinner beneath the branches and let a friend play your first song on guitar.'],
['kerala','Alappuzha','Houseboat','Munnar','Tea estate','Share a pot of tea while the morning cloud lifts off the hills.','Walk between banks of white flowers to a terrace overlooking the tea rows.','Come back inside for a meal served on banana leaves, with a window seat for each family.'],
['maharashtra','Pune','Wada courtyard','Nashik','Vineyard','Meet your guests beneath the vines as the sun begins to set.','Frame a quiet exchange of vows with two rows of vines running down the slope.','Sit side by side at a low table and watch the lamps come on across the vineyard.'],
['uttarakhand','Garhwal','Temple courtyard','Rishikesh','Riverside retreat','Hear the river long before you see it through the trees.','A riverside terrace gives everyone a view of the hills through the ivory mandap.','Carry the warmth indoors for supper with the sound of the river outside.'],
['himachal-pradesh','Kullu Valley','Alpine meadow','Manali','Apple orchard','Follow ribbons tied between apple trees towards the orchard clearing.','Meet under a canopy of branches. In blossom season, petals fall on your shoulders.','Have a late lunch on the farmhouse veranda with a warm apple dessert to share.'],
['jammu-and-kashmir','Srinagar','Lakeside garden','Gulmarg','Mountain lodge','Step out onto a lodge lawn with the firs and the high ridges in sight.','Follow a woven runner to a meadow ceremony with a view in every direction.','Pass cups of warm kahwa around the lodge while friends take turns telling stories.'],
['rajasthan','Jodhpur','Royal palace','Udaipur','Lake terrace','Walk beside the lake with the white palace façades just across the water.','Exchange garlands on a flower-lined terrace while the reflections begin to turn gold.','Linger over a rooftop dinner with the city lights doubled in the lake.'],
['andaman-and-nicobar-islands','Swaraj Dweep','Palm cove','Shaheed Dweep','Island deck','Gather under the broad leaves of a resort garden overlooking the bay.','Face the open water on a timber deck with your guests in a half circle.','Share a small island supper as the last boat crosses the bay.'],
['assam','Jorhat','Tea garden','Guwahati','River veranda','Receive each guest on a shaded veranda overlooking the Brahmaputra.','Let the colours of woven red and white cloth frame a small ceremony above the river.','Watch the ferry lights from the end of a long flower-lined table.'],
['puducherry','White Town','Villa courtyard','Karaikal','Coastal lawn','Welcome your guests with cool drinks on the sea-facing lawn.','Take your vows under a turquoise canopy, with the palms stirring behind you.','Leave a row of chairs facing the water for quiet conversations after dinner.'],
['lakshadweep','Agatti','Lagoon canopy','Bangaram','Coconut grove','Find the little path from the sand into the shade of the coconut trees.','Sit together beneath the palms with the blue lagoon just beyond.','Keep the supper small enough for one candlelit table and a single toast.'],
['manipur','Imphal Valley','Lotus garden','Moirang','Lake veranda','Pause on a timber veranda overlooking Loktak Lake.','Take your seats beside one another under red and ivory woven cloth.','As the lake darkens, pull the chairs closer for a family supper.'],
['gujarat','Kutch','Salt horizon','Ahmedabad','Heritage haveli','Enter a carved timber doorway from the narrow lanes of the old city.','Marigolds run from one balcony to another above the courtyard ceremony.','Invite your families to lead a circle of garba after supper.'],
['ladakh','Leh','Valley rooftop','Sham Valley','Apricot orchard','Meet the family for tea among the apricot trees.','A simple canopy gives shade as the pale mountain walls fill the horizon.','Offer a warm lunch before the shadows reach the orchard.'],
['mizoram','Lunglei','Chapel garden','Aizawl','Hillside deck','Step out onto a terrace just as the first house lights appear.','A friend reads a blessing beside you, with the hillside rising behind.','Raise a toast under strings of lights echoing the town below.'],
['sikkim','Gangtok','Flower terrace','Pelling','Pine retreat','Welcome everyone with tea on the sheltered side of a timber lodge.','An aisle of yellow flowers opens onto a view through the pines.','Gather inside by the windows as cloud drifts across the last ridge.'],
['andhra-pradesh','Krishna Delta','Canal veranda','Visakhapatnam','Coastal terrace','Meet before breakfast to watch the sky lighten over the Bay of Bengal.','Take your places between swags of jasmine as the first light catches the sea.','Serve a slow breakfast on the terrace and leave the evening open for music.'],
['arunachal-pradesh','Ziro','Bamboo terrace','Dirang','Mountain lodge','Share something warm beside a garden fire as the hills change colour.','Hold your ceremony on the lawn, with the lodge doors open behind you.','Come in from the cool for dinner around a long wooden table.'],
['bihar','Mithila','Painted courtyard','Bhagalpur','Mango orchard','Set out a row of woven seats in the shade of an old mango tree.','Marigolds loop from the branches to mark the place where you meet.','Have lunch in the orchard while an older relative tells the story of their wedding.'],
['chandigarh','The city garden','Modernist villa','The skyline','Rooftop supper','Join your guests above the lights of the city at the end of the day.','Keep the ceremony on the open terrace, facing the outline of the hills.','Turn the rooftop into a dance floor under fine strings of lights.'],
['chhattisgarh','Bastar','Sal grove','Chitrakote','Falls retreat','Gather on a sheltered resort veranda looking towards the falls.','Stand close enough to hear each other above the distant rush of water.','Stay on the veranda to share warm plates as the forest grows dark.'],
['dadra-and-nagar-haveli-and-daman-and-diu','Diu','Stone terrace','Silvassa','River garden','Follow hanging jasmine from the garden entrance to the river lawn.','Exchange promises beneath a leafy canopy with the river on one side.','Let the scent of jasmine carry through dinner at the garden tables.'],
['delhi','South Delhi','Sandstone garden','Old Delhi','Haveli dinner','Walk from a busy lane into the hush of a marble courtyard.','Exchange flowers beneath an old arch lined with deep red roses.','Let each course carry a memory, from a childhood snack to your favourite sweet.'],
['haryana','Karnal','Country haveli','Gurugram','Aravalli retreat','Walk from the garden gate to a pond with the hills reflected in it.','Sit under cream roses with your closest friends gathered around the water.','Return to the terrace for a dinner lit by the reflections of floating lamps.'],
['jharkhand','Chota Nagpur','Falls clearing','Ranchi','Hilltop garden','Follow coral silk through the trees to the top of the garden.','Let the afternoon sun filter through the canopy as you exchange vows.','As the sky goes pink, share your first meal overlooking the plateau.'],
['karnataka','Mysuru','Palace courtyard','Coorg','Coffee estate','Start on a plantation veranda with freshly brewed coffee.','Meet in the shade of the estate trees beneath a trail of small white flowers.','Sit down to lunch in the bungalow while the coffee cools on the sill.'],
['madhya-pradesh','Orchha','River terrace','Bhopal','Lakeside arches','Step into a shaded arcade overlooking the lake.','Frame your vows with a single scalloped arch open to the water.','Share a candlelit dinner while the lights on the far shore come on.'],
['meghalaya','Khasi Hills','Mist garden','Umiam Lake','Lakeside lunch','Welcome friends to a lodge looking across the still water.','Exchange vows under white canvas with a view of the wooded banks.','Raise the sides of the tent for a long lunch when the rain clears.'],
['nagaland','Kohima','Timber lodge','Dimapur','Bamboo garden','Step onto a lawn edged with brick and tall bamboo.','A narrow band of handwoven cloth marks the two seats at the centre.','Give the first toast to the person who introduced you.'],
['odisha','Bhubaneswar','Appliqué courtyard','Puri','Coastal garden','Cross a private garden with the sea visible between palms.','Stand together beneath a canopy of deep red cloth against the blue sky.','Follow the glow of the lamps back through the garden for supper.'],
['punjab','Amritsar','Phulkari courtyard','Patiala','Farm celebration','Follow the beat of a dhol through the farmhouse gates.','Have your ceremony on the lawn beside the fields, framed in golden cloth.','Ask a relative to teach your friends the first steps on the dance floor.'],
['tamil-nadu','Chettinad','Ancestral house','Mamallapuram','Seaside lawn','Jasmine garlands mark the route from a stone pavilion to the lawn.','Take your places just after sunrise with the sea breeze at your backs.','Walk back together for breakfast served on banana leaves.'],
['telangana','Hyderabad','Poolside arcade','Old Hyderabad','Mirrored hall','Walk through tall doors as chandeliers light up in the mirrors.','Meet on a carpet of flowers with friends seated along either side.','Bring everyone to one long table for a slow Hyderabadi dinner.'],
['tripura','Melaghar','Lake pavilion','Agartala','Palm garden','Follow a path beneath palms to a bright woven canopy.','Exchange your promises beneath bands of red and white cloth.','Let the afternoon drift into a garden supper with your families.'],
['uttar-pradesh','Varanasi','River rooftop','Lucknow','Old city terrace','Welcome friends with jasmine and a view across the rooftops.','Exchange vows against a line of domes just as the sky turns rose.','Silver lanterns along the terrace lead everyone to an Awadhi supper.'],
['west-bengal','Kolkata','Rajbari courtyard','Darjeeling','Tea bungalow','Serve the first pot of tea on the estate veranda as the hills appear.','Meet at the edge of the lawn with neat rows of tea below you.','Come back to the bungalow for portraits, lunch and a second pot of tea.']
];

const sequences={
 royal:['rajasthan-gallery','royal','palace-exterior','A palace welcome','The courtyard falls quiet as you step beneath the first sandstone arch.','Among the roses','A path of rose petals leads to your mandap. You spot a familiar face in the front row.','When the palace lights up','Step outside for a minute. Across the square, the palace has turned to gold.'],
 dunes:['rajasthan-desert','dunes','moments/thar','A path of lanterns','Beyond the last dune, a crimson canopy moves in the warm air.','Under crimson silk','Take your places on the sand. For a moment, all you hear is the cloth in the wind.','A fire under the stars','The sand is cool now. Your families have pulled their cushions close around the fire.'],
 'jaipur-courtyard':['jaipur-courtyard','moments/roses','moments/jaipur','Through the pink arch','Rose petals trace a path from the edge of the garden into the courtyard.','A garden in bloom','The light through the pink canopy falls across your hands as you make your promises.','A balcony for two','Look down at the tables. Two families who met this morning are already passing plates.'],
 beach:['goa-coast','beach','moments/goa','At the water’s edge','Slip off your shoes. Beyond the palms, the whole horizon is turning coral.','Vows at sunset','The tide draws a line behind the mandap. You can hear the waves between each promise.','Dinner by the tide','The lanterns sway. A friend at the far end of the table is about to tell your favourite story.'],
 boat:['kerala-backwaters','boat','moments/kerala','Along the backwaters','There is a boat waiting at the landing. The palms double in the still water.','Under a woven roof','A kettuvallam, a traditional houseboat, holds your jasmine-draped ceremony close to the water.','Back on the bank','Dinner is laid on banana leaves. Behind you, the boat glows through the palms.'],
 wada:['wada','maharashtra-antarpat','moments/pune','Before the first look','An embroidered cloth called the antarpat hangs between you. You can just see a pair of shoes.','The cloth lifts','As the blessing verses end, the cloth lowers. For a second, you both forget about the garlands.','The family table','Someone leans in with an old joke. This is the laugh you want to remember.'],
 valley:['himachal-pradesh','valley','moments/kullu','Out of the cedars','The last turn in the woodland path brings the whole valley into view.','A seat above the valley','The snowy ridge rises above the flower canopy. Your guests draw their shawls close.','Under the pines','Dinner is ready between the cedars. The peaks are still visible, pale against the blue.'],
 'valley-temple':['uttarakhand-temple','valley-temple','moments/garhwal','The stone approach','Follow the marigolds towards a temple courtyard as morning reaches the mountains.','Beneath the bell','Your families gather near the threshold. A flower canopy frames the snow line behind you.','A last light','Stand side by side with a lamp each, watching the mountains disappear into dusk.'],
 lake:['jammu-and-kashmir','lake','moments/srinagar','The chinar garden','Step beneath broad leaves. The lake appears between the branches.','A lakeside promise','The water reflects your flower canopy. A small boat moves quietly along the shore.','A boat for two','Drift away for a moment in a shikara, a wooden boat, as the pavilion lights come on.']
};
function mainStory(base,key,city,kind){
 const seq=sequences[base.photo];
 const story={...base,city,kind,key,setting:city+' · '+kind};
 if(seq){
  story.frames=seq.slice(0,3);
  story.chapters=[seq.slice(3,5),seq.slice(5,7),seq.slice(7)];
  story.photo=story.frames[1];
 }
 return story;
}
// An evening detail for each of the regional landscapes, in route order.
const evenings=[
 ['The last ferry light','Trade the beach for a candlelit table under the palms. Let the sound of water fill the pause after a toast.'],
 ['One more cup','Share tea from the estate as the kitchen brings out your favourite sweet. There is still a little light over the rows.'],
 ['At the villa table','A long table waits under the open sky, close enough for a toast without a microphone.'],
 ['The colour of the sea','Bring the party back to the lodge for an early supper. From the veranda the lagoon is turning silver.'],
 ['Tea by the pond','Take two chairs to the edge of the veranda and watch the last light on the lotus leaves.'],
 ['When the mirrors shine','The salt flats fade to grey and the tiny mirrors on your canopy begin to catch the lantern light.'],
 ['A table in the warm','Stay long enough to see the last light leave the ridge, then follow your guests inside for soup.'],
 ['Blue afterglow','Gather everyone on the garden terrace for a song before the light leaves the hills.'],
 ['As the clouds return','Warm your hands around a cup on the terrace. The family photos have become a round of hugs.'],
 ['Beside the canal','The first lamps shine twice, on the veranda and in the canal. Sit with both families for a long meal.'],
 ['Rice fields at dusk','Pull up two chairs facing the terraces. There is time for a quiet minute before the first toast.'],
 ['A story on the wall','Ask a relative to choose a favourite painted detail and tell its story over dinner.'],
 ['Light through the brick','As the garden falls into shadow, the house lights draw a pattern across the dinner table.'],
 ['Pass the first plate','The first helping makes its way from hand to hand. Nobody is in a hurry to leave.'],
 ['A last look west','Share a sunset toast on the terrace while the stone still holds the warmth of the day.'],
 ['The lantern walk','Between the arches, your friends have made a path of lights leading to dinner.'],
 ['Beyond the gateway','Come back through the gates together. The family courtyard has filled with music.'],
 ['The sound of water','Gather under cover for a late lunch. You can still hear the falls between conversations.'],
 ['A jasmine keepsake','Slip one small flower from your garland into a book before you sit down with your guests.'],
 ['A riverside toast','Your guests raise their glasses before the last colour disappears from the water.'],
 ['A pause in the rain','Ask everyone out for a group picture before the next shower. Supper is waiting inside.'],
 ['Around one table','A long table brings everyone close beneath the roof, even as the hills disappear into dusk.'],
 ['A courtyard of light','Carry a brass lamp to the supper table and watch the patterns on the cloth come alive.'],
 ['Make room for the drum','At the first beat of the double-headed dhol, a few chairs slide back to make room.'],
 ['Lunch at the house','Come inside to a row of bright green banana leaves and sit down beside the people who raised you.'],
 ['The terrace supper','The last course can wait while a friend at the far end finishes their toast.'],
 ['Across the lake','Pause for a photograph as the palace lights stretch across the water.'],
 ['A toast above the river','Lights begin to mark the riverbank while the last guests finish speaking.'],
 ['From the balconies','Call everyone down from the galleries for a meal in the courtyard, with a favourite sweet to finish.']
];

export const places=new Map(routes.map(([slug,city,kind,other,style,arrival,ceremony,dinner],index)=>{
 const list=[mainStory(stories[slug],slug==='rajasthan'?'jodhpur':'classic',city,kind)];
 if(index>=7)list[0].chapters=[...list[0].chapters.slice(0,2),evenings[index-7]];
 if(slug==='rajasthan')list.push(mainStory(rajasthanSettings.desert,'desert','Jaisalmer','Thar Desert'), mainStory(rajasthanSettings.jaipur,'jaipur','Jaipur','Rose courtyard'));
 list.push({key:other.toLowerCase().replaceAll(' ','-'),city:other,kind:style,setting:other+' · '+style,photo:'places/'+(index+1),blurb:arrival+' '+ceremony,chapters:[[other,arrival],[style,ceremony],['After your vows',dinner]]});
 return [slug,list];
}));
export function getStory(slug,key){const list=places.get(slug);return list.find(s=>s.key===key)||list[0];}

