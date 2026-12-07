(function () {
  const CATS = { A: 'Aardrijkskunde', G: 'Geschiedenis', N: 'Natuur', S: 'Sport', M: 'Muziek', F: 'Film & tv', W: 'Wetenschap', T: 'Taal', E: 'Eten', B: 'Nederland & België', L: 'Algemeen' };
  // Per regel: categorie|vraag|goed antwoord|fout|fout|fout
  const RAW = `A|Wat is de hoofdstad van Australië?|Canberra|Sydney|Melbourne|Perth
A|Wat is de hoofdstad van Canada?|Ottawa|Toronto|Montreal|Vancouver
A|Wat is de langste rivier van Europa?|Wolga|Donau|Rijn|Loire
A|Welk land heeft de grootste oppervlakte ter wereld?|Rusland|Canada|China|Verenigde Staten
A|Wat is de hoogste berg ter wereld?|Mount Everest|K2|Kilimanjaro|Mont Blanc
A|In welk werelddeel ligt Egypte?|Afrika|Azië|Europa|Oceanië
A|Wat is de hoofdstad van Spanje?|Madrid|Barcelona|Sevilla|Valencia
A|Welke oceaan is de grootste?|Grote Oceaan|Atlantische Oceaan|Indische Oceaan|Noordelijke IJszee
A|Wat is de hoofdstad van Noorwegen?|Oslo|Bergen|Stockholm|Kopenhagen
A|Door welke stad stroomt de Seine?|Parijs|Lyon|Marseille|Bordeaux
A|Wat is de hoofdstad van Japan?|Tokio|Kioto|Osaka|Seoul
A|Welk land heeft de vorm van een laars?|Italië|Griekenland|Spanje|Portugal
A|Wat is de grootste woestijn van Afrika?|Sahara|Kalahari|Namib|Gobi
A|Wat is de hoofdstad van Turkije?|Ankara|Istanboel|Izmir|Antalya
A|Op welk continent ligt de Amazone?|Zuid-Amerika|Afrika|Azië|Noord-Amerika
A|Wat is de hoofdstad van Portugal?|Lissabon|Porto|Faro|Madrid
A|Welke zee ligt tussen Europa en Afrika?|Middellandse Zee|Rode Zee|Zwarte Zee|Kaspische Zee
A|Wat is de hoofdstad van Griekenland?|Athene|Thessaloniki|Sparta|Kreta
A|Welk land ligt tussen Frankrijk en Spanje in de Pyreneeën?|Andorra|Monaco|Liechtenstein|San Marino
A|Wat is de hoofdstad van Ierland?|Dublin|Belfast|Cork|Galway
A|Op welk eiland ligt de vulkaan Etna?|Sicilië|Sardinië|Corsica|Kreta
A|Wat is de hoofdstad van Egypte?|Caïro|Alexandrië|Luxor|Gizeh
A|Welk land heeft de meeste inwoners van Zuid-Amerika?|Brazilië|Argentinië|Colombia|Peru
A|Wat is het kleinste land ter wereld?|Vaticaanstad|Monaco|San Marino|Malta
G|In welk jaar begon de Tweede Wereldoorlog in Europa?|1939|1914|1940|1945
G|In welk jaar viel de Berlijnse Muur?|1989|1991|1985|1979
G|Wie was de eerste mens op de maan?|Neil Armstrong|Buzz Aldrin|Joeri Gagarin|Michael Collins
G|In welk jaar landde de eerste mens op de maan?|1969|1965|1972|1959
G|Welk volk bouwde de piramides van Gizeh?|De oude Egyptenaren|De Romeinen|De Grieken|De Maya's
G|Wie ontdekte in 1492 Amerika voor de Spaanse kroon?|Christoffel Columbus|Vasco da Gama|Ferdinand Magellaan|Abel Tasman
G|In welk jaar eindigde de Tweede Wereldoorlog?|1945|1944|1946|1950
G|Welke Franse keizer verloor de slag bij Waterloo?|Napoleon Bonaparte|Lodewijk XIV|Karel de Grote|Lodewijk XVI
G|In welk land staat de Chinese Muur?|China|Mongolië|Japan|Korea
G|Welk schip zonk in 1912 na een botsing met een ijsberg?|Titanic|Lusitania|Bismarck|Britannic
G|Wie was de eerste president van de Verenigde Staten?|George Washington|Abraham Lincoln|Thomas Jefferson|John Adams
G|In welke stad werd Julius Caesar vermoord?|Rome|Athene|Alexandrië|Napels
G|In welk jaar begon de Eerste Wereldoorlog?|1914|1912|1916|1918
G|Wie schreef het dagboek dat in het Achterhuis in Amsterdam ontstond?|Anne Frank|Etty Hillesum|Corrie ten Boom|Annie M.G. Schmidt
G|Welke beschaving bouwde Machu Picchu?|De Inca's|De Azteken|De Maya's|De Olmeken
G|In welk jaar vond de Franse Revolutie plaats (bestorming van de Bastille)?|1789|1689|1815|1848
G|Wie vond de boekdrukkunst met losse letters uit in Europa?|Johannes Gutenberg|Leonardo da Vinci|Galileo Galilei|Erasmus
G|Welke stad werd in het jaar 79 bedolven door de Vesuvius?|Pompeii|Rome|Florence|Venetië
G|Wie was de eerste mens in de ruimte?|Joeri Gagarin|Neil Armstrong|John Glenn|Valentina Teresjkova
G|Hoe heette de Nederlandse ontdekkingsreiziger naar wie Tasmanië is vernoemd?|Abel Tasman|Willem Barentsz|Michiel de Ruyter|Jan van Riebeeck
G|In welk jaar werd de euro als munt in omloop gebracht?|2002|1999|2000|2004
G|Welke koningin regeerde ruim 63 jaar over het Verenigd Koninkrijk in de 19e eeuw?|Victoria|Elizabeth I|Anne|Mary
G|Welke Romeinse godin is de naamgever van de planeet Venus?|De godin van de liefde|De godin van de oorlog|De godin van de jacht|De godin van de oogst
G|Welke Nederlandse schilder maakte 'De Nachtwacht'?|Rembrandt van Rijn|Johannes Vermeer|Vincent van Gogh|Frans Hals
G|Welk land schonk het Vrijheidsbeeld aan de Verenigde Staten?|Frankrijk|Engeland|Spanje|Nederland
N|Hoeveel poten heeft een spin?|Acht|Zes|Tien|Twaalf
N|Wat is het grootste dier dat ooit heeft geleefd?|Blauwe vinvis|Afrikaanse olifant|Tyrannosaurus|Potvis
N|Hoe heet een jong van een kangoeroe?|Joey|Kalf|Welp|Veulen
N|Welk dier is het snelste landdier?|Jachtluipaard|Leeuw|Antilope|Paard
N|Hoeveel harten heeft een octopus?|Drie|Eén|Twee|Acht
N|Wat eet een panda vooral?|Bamboe|Vis|Bessen|Insecten
N|Welke vogel kan achteruit vliegen?|Kolibrie|Zwaluw|Mus|Valk
N|Hoe heet het proces waarbij planten met zonlicht suiker maken?|Fotosynthese|Verdamping|Bestuiving|Kieming
N|Welk zoogdier kan echt vliegen?|Vleermuis|Vliegende eekhoorn|Vliegende vis|Suikereekhoorn
N|Hoeveel poten heeft een insect?|Zes|Vier|Acht|Tien
N|Wat is een groep wolven?|Roedel|Kudde|Zwerm|School
N|Welk dier heeft de langste nek?|Giraffe|Struisvogel|Kameel|Lama
N|Hoe heet de larve van een kikker?|Kikkervisje|Rups|Made|Pop
N|Welke boom draagt eikels?|Eik|Beuk|Kastanje|Berk
N|Uit welke bloem wordt vanille gewonnen?|Orchidee|Lelie|Roos|Tulp
N|Wat is het grootste orgaan van het menselijk lichaam?|De huid|De lever|De longen|De darmen
N|Hoeveel botten heeft een volwassen mens ongeveer?|206|156|306|256
N|Welk dier legt de grootste eieren?|Struisvogel|Emoe|Krokodil|Pinguïn
N|Wat zijn walvissen?|Zoogdieren|Vissen|Reptielen|Amfibieën
N|Waar slaat een kameel vooral vet in op?|In de bult|In de poten|In de staart|In de nek
N|Welk dier staat bekend als de koning van de jungle?|Leeuw|Tijger|Olifant|Gorilla
N|Hoe heet een mannetjesbij?|Dar|Hommel|Werkster|Koningin
N|Welk seizoen begint op het noordelijk halfrond rond 21 juni?|Zomer|Lente|Herfst|Winter
S|Hoeveel spelers staan er per team op het veld bij voetbal?|Elf|Tien|Twaalf|Negen
S|Om de hoeveel jaar worden de Olympische Zomerspelen gehouden?|Vier jaar|Twee jaar|Drie jaar|Vijf jaar
S|Hoeveel punten is een touchdown waard in American football?|Zes|Drie|Zeven|Twee
S|Welke sport speel je op Wimbledon?|Tennis|Golf|Cricket|Polo
S|Hoe lang is een marathon ongeveer?|42,195 km|40 km|21,1 km|50 km
S|Hoeveel ringen heeft het olympisch symbool?|Vijf|Vier|Zes|Zeven
S|In welke sport kun je een hole-in-one slaan?|Golf|Tennis|Honkbal|Hockey
S|Hoeveel spelers heeft een basketbalteam tegelijk op het veld?|Vijf|Zes|Zeven|Vier
S|Welke kleur heeft de trui van de klassementsleider in de Tour de France?|Geel|Groen|Rood|Wit
S|Hoeveel velden heeft een schaakbord?|64|81|100|49
S|Bij welke sport gebruik je een shuttle?|Badminton|Squash|Tafeltennis|Tennis
S|Hoe heet de Nederlandse sport waarbij je een bal in een mand gooit zonder bord?|Korfbal|Handbal|Netbal|Basketbal
S|In welk land zijn de Olympische Spelen ontstaan?|Griekenland|Italië|Frankrijk|Egypte
S|Hoeveel pinnen staan er bij bowlen klaar?|Tien|Negen|Twaalf|Acht
S|Welk land won het eerste WK voetbal in 1930?|Uruguay|Brazilië|Argentinië|Italië
S|Hoeveel sets moet je bij de mannen op een Grand Slam winnen om een partij te winnen?|Drie|Twee|Vier|Vijf
S|Wat is bij darts de hoogste score met drie pijlen?|180|150|200|120
S|Bij welke sport hoort de term 'love' voor nul punten?|Tennis|Golf|Cricket|Badminton
S|Hoeveel minuten duurt een officiële voetbalwedstrijd zonder blessuretijd?|90|80|100|60
S|In welke sport worden de termen 'strike' en 'homerun' gebruikt?|Honkbal|Cricket|Golf|Rugby
S|Welke vorm heeft een rugbybal?|Ovaal|Rond|Vierkant|Plat
S|Hoeveel spelers telt een volleybalteam op het veld?|Zes|Vijf|Zeven|Acht
S|Welke stad organiseerde in 1928 de Olympische Zomerspelen?|Amsterdam|Antwerpen|Parijs|Londen
M|Hoeveel snaren heeft een standaard gitaar?|Zes|Vier|Vijf|Zeven
M|Welke componist werd doof en schreef toch zijn Negende symfonie?|Ludwig van Beethoven|Wolfgang Amadeus Mozart|Johann Sebastian Bach|Joseph Haydn
M|Hoeveel toetsen heeft een standaard piano?|88|76|96|72
M|Uit welk land komt de band ABBA?|Zweden|Noorwegen|Denemarken|Finland
M|Uit welke stad kwam de band The Beatles?|Liverpool|Londen|Manchester|Birmingham
M|Welk instrument bespeelt een drummer niet?|Viool|Snaredrum|Bekken|Basdrum
M|Welke componist schreef 'Die Zauberflöte'?|Wolfgang Amadeus Mozart|Ludwig van Beethoven|Richard Wagner|Franz Schubert
M|Hoeveel lijnen heeft een notenbalk?|Vijf|Vier|Zes|Zeven
M|Welke zanger werd 'The King of Pop' genoemd?|Michael Jackson|Elvis Presley|Prince|Freddie Mercury
M|Welke zanger werd 'The King' of 'The King of Rock and Roll' genoemd?|Elvis Presley|Chuck Berry|Little Richard|Johnny Cash
M|Welke band had Freddie Mercury als zanger?|Queen|The Rolling Stones|Led Zeppelin|U2
M|Tot welke instrumentfamilie hoort de saxofoon?|Houtblazers|Koperblazers|Strijkers|Slagwerk
M|Wat betekent 'forte' in muziek?|Hard|Zacht|Snel|Langzaam
M|Hoeveel spelers telt een strijkkwartet?|Vier|Drie|Vijf|Zes
M|Welke dans komt oorspronkelijk uit Argentinië?|Tango|Wals|Salsa|Flamenco
M|Welk land won in 1975 het Eurovisiesongfestival met 'Ding-a-dong'?|Nederland|België|Zweden|Ierland
M|Welk instrument heeft pedalen en snaren en wordt bespeeld met de vingers, vaak in een orkest?|Harp|Cello|Contrabas|Gitaar
M|Hoe heet het grootste strijkinstrument in een orkest?|Contrabas|Cello|Altviool|Viool
M|Welke componist schreef 'De vier jaargetijden'?|Antonio Vivaldi|Johann Sebastian Bach|Georg Friedrich Händel|Frédéric Chopin
M|Welke componist uit Polen schreef vooral voor de piano?|Frédéric Chopin|Franz Liszt|Johannes Brahms|Edvard Grieg
M|Welk land won met 'Waterloo' het Eurovisiesongfestival van 1974?|Zweden|Nederland|Engeland|Frankrijk
M|Wat is de naam voor een muziekstuk voor één zanger in een opera?|Aria|Koraal|Ouverture|Finale
M|Hoeveel tellen heeft een hele noot in een 4/4-maat?|Vier|Twee|Drie|Een
F|Welke kleur heeft Shrek?|Groen|Blauw|Geel|Grijs
F|Hoe heet het speelgoedcowboytje in 'Toy Story'?|Woody|Buzz|Andy|Rex
F|In welke film zingt Elsa 'Let It Go'?|Frozen|Tangled|Moana|Brave
F|Hoe heet de leeuwenwelp in 'The Lion King'?|Simba|Nala|Mufasa|Scar
F|Welke tovenaarsschool bezoekt Harry Potter?|Zweinstein|Klammerburcht|Avondrood|Beauxbatons
F|Welke dinosaurus-film van Steven Spielberg verscheen in 1993?|Jurassic Park|King Kong|Godzilla|Land of the Lost
F|Hoe heet de vis die Marlin zoekt in de Pixar-film uit 2003?|Nemo|Dory|Gill|Bruce
F|Welk huisdier heeft Kuifje?|Een hond, Bobbie|Een kat, Minoes|Een papegaai, Rocco|Een paard, Bles
F|Hoe heet de beroemde muis van Walt Disney?|Mickey Mouse|Jerry|Speedy Gonzales|Stuart Little
F|Welke kleur hebben de Smurfen?|Blauw|Groen|Rood|Paars
F|Wie is de grote vijand van Batman met een eeuwige grijns?|De Joker|Lex Luthor|Magneto|Darth Vader
F|Welk personage zegt 'Ik ben je vader' in 'Star Wars'?|Darth Vader|Obi-Wan Kenobi|Yoda|Han Solo
F|Hoe heet de stad waar de Simpsons wonen?|Springfield|Shelbyville|Riverdale|Quahog
F|In welke stripreeks komt Obelix voor?|Asterix|Suske en Wiske|Lucky Luke|Kuifje
F|Welke Nederlandse animatiefiguur is een eendje?|Alfred J. Kwak|Paulus de boskabouter|Bolke de beer|Pluk
F|Welke filmprijs is een gouden beeldje dat in Hollywood wordt uitgereikt?|Oscar|Gouden Kalf|Gouden Palm|Gouden Beer
F|Welke prijs wordt uitgereikt op het Nederlands Film Festival in Utrecht?|Gouden Kalf|Gouden Leeuw|Oscar|Zilveren Beer
F|Hoe heet de sneeuwpop in 'Frozen'?|Olaf|Sven|Kristoff|Hans
F|Welke superheld komt van de planeet Krypton?|Superman|Spider-Man|Batman|Iron Man
F|Hoe heet de vriend van Suske?|Wiske|Lambik|Jerom|Sidonia
F|Wat gebeurt er met Pinokkio als hij liegt?|Zijn neus groeit|Zijn oren groeien|Hij wordt blauw|Hij krimpt
F|In welk sprookje verliest een meisje een glazen muiltje?|Assepoester|Sneeuwwitje|Doornroosje|Roodkapje
F|Hoeveel dwergen wonen er bij Sneeuwwitje?|Zeven|Vijf|Zes|Acht
F|Welk personage woont in een ananas onder de zee?|SpongeBob|Patrick|Octo|Meneer Krabs
W|Wat is het scheikundig symbool van water?|H2O|CO2|O2|NaCl
W|Welke planeet staat het dichtst bij de zon?|Mercurius|Venus|Mars|Aarde
W|Wat is de grootste planeet van ons zonnestelsel?|Jupiter|Saturnus|Neptunus|Uranus
W|Bij hoeveel graden Celsius kookt water op zeeniveau?|100|90|80|120
W|Welke planeet staat bekend als de rode planeet?|Mars|Venus|Jupiter|Mercurius
W|Wat is het scheikundig symbool van goud?|Au|Ag|Go|Gd
W|Hoeveel planeten heeft ons zonnestelsel?|Acht|Negen|Zeven|Tien
W|Welk gas ademen mensen vooral in om te overleven?|Zuurstof|Stikstof|Koolstofdioxide|Helium
W|Wie bedacht de relativiteitstheorie?|Albert Einstein|Isaac Newton|Niels Bohr|Stephen Hawking
W|Wat meet een thermometer?|Temperatuur|Luchtdruk|Windsnelheid|Vochtigheid
W|Bij welke temperatuur bevriest water?|0 °C|−10 °C|4 °C|−4 °C
W|Welke planeet heeft de opvallendste ringen?|Saturnus|Jupiter|Mars|Venus
W|Wat is het scheikundig symbool van ijzer?|Fe|Ir|Ij|Zn
W|Hoe heet de kracht die dingen naar de aarde laat vallen?|Zwaartekracht|Magnetisme|Wrijving|Stuwkracht
W|Hoeveel graden telt een rechte hoek?|90|45|180|60
W|Wat is de natuurkundige eenheid van elektrische stroom?|Ampère|Volt|Watt|Ohm
W|Wat is het snelste in het heelal?|Licht|Geluid|Een raket|Een komeet
W|Hoe heet het dichtstbijzijnde hemellichaam bij de aarde?|De maan|Mars|De zon|Venus
W|Welke wetenschapper ontdekte penicilline?|Alexander Fleming|Louis Pasteur|Marie Curie|Robert Koch
W|Hoeveel zijden heeft een zeshoek?|Zes|Vijf|Zeven|Acht
W|Wat is de wortel van 144?|12|14|11|16
W|Welk deel van de cel bevat het DNA?|De celkern|Het celmembraan|Het cytoplasma|De celwand
W|Welke Nederlandse wetenschapper zag als een van de eersten bacteriën door een zelfgemaakte microscoop?|Antoni van Leeuwenhoek|Christiaan Huygens|Hendrik Lorentz|Herman Boerhaave
W|Hoeveel is 7 maal 8?|56|54|48|64
T|Wat is het meervoud van 'kind'?|Kinderen|Kinds|Kinden|Kinderes
T|Wat is een synoniem van 'snel'?|Vlug|Traag|Groot|Zwaar
T|Wat is het tegenovergestelde van 'oud'?|Jong|Groot|Klein|Wijs
T|Hoe noem je een woord dat van achter naar voren hetzelfde is, zoals 'lepel'?|Palindroom|Anagram|Synoniem|Homoniem
T|Wat is de verleden tijd van 'lopen' (ik)?|Liep|Loopte|Lopte|Gelopen
T|Wat betekent het spreekwoord 'De appel valt niet ver van de boom'?|Kinderen lijken op hun ouders|Fruit is gezond|Wie wacht krijgt|Haast je niet
T|Welk woord is een lidwoord?|De|En|Op|Met
T|Hoeveel letters heeft het Nederlandse alfabet?|26|24|28|25
T|Wat is het verkleinwoord van 'boom'?|Boompje|Boomtje|Boomje|Boometje
T|Wat is de juiste spelling?|Eigenlijk|Eigelijk|Eigenlek|Eigelijks
T|Wat betekent 'met de deur in huis vallen'?|Meteen ter zake komen|Struikelen|Te laat komen|Iets breken
T|Welk woord is een werkwoord?|Fietsen|Fiets|Fietser|Fietspad
T|Hoe noem je woorden met dezelfde betekenis?|Synoniemen|Antoniemen|Homofonen|Anagrammen
T|Wat betekent 'iemand een hart onder de riem steken'?|Iemand moed inspreken|Iemand pijn doen|Iemand verrassen|Iemand vastbinden
T|Welke taal wordt in Suriname officieel gesproken?|Nederlands|Engels|Spaans|Portugees
T|Wat is de verleden tijd van 'zijn' (wij)?|Waren|Zijnden|Waarden|Wassen
T|Hoe heet het teken '?'?|Vraagteken|Uitroepteken|Puntkomma|Dubbele punt
T|Wat betekent 'twee vliegen in één klap slaan'?|Twee dingen tegelijk bereiken|Een wedstrijd winnen|Ruzie maken|Hard werken
T|Wat is het vrouwelijk woord voor 'leeuw'?|Leeuwin|Leeuwes|Leeuwster|Leeuwse
T|In welke taal betekent 'merci' dank je?|Frans|Spaans|Italiaans|Duits
T|Wat betekent het Engelse woord 'butterfly'?|Vlinder|Boter|Vlieg|Bij
T|Welke van deze woorden is een bijvoeglijk naamwoord?|Mooi|Lopen|Huis|Onder
E|Uit welk land komt de pizza oorspronkelijk?|Italië|Griekenland|Frankrijk|Spanje
E|Wat is de hoofdingrediënt van guacamole?|Avocado|Tomaat|Komkommer|Erwten
E|Van welke plant komt chocolade?|Cacaoboom|Koffieplant|Suikerriet|Vanilleplant
E|Uit welk land komt sushi?|Japan|China|Thailand|Korea
E|Wat is tofu gemaakt van?|Sojabonen|Rijst|Melk|Kikkererwten
E|Welke groente wordt gebruikt voor zuurkool?|Witte kool|Spinazie|Andijvie|Bloemkool
E|Van welk graan wordt het meeste brood gebakken?|Tarwe|Rijst|Mais|Gierst
E|Wat is hummus vooral gemaakt van?|Kikkererwten|Linzen|Bonen|Aardappelen
E|Welke kaas heeft grote gaten?|Emmentaler|Brie|Feta|Mozzarella
E|Uit welke stad komt de Wiener Schnitzel van oorsprong (naam)?|Wenen|Berlijn|München|Zürich
E|Welke vrucht is geel en krom?|Banaan|Citroen|Peer|Ananas
E|Wat is het hoofdingrediënt van paella?|Rijst|Pasta|Aardappel|Couscous
E|Welk land staat bekend om croissants en stokbrood?|Frankrijk|Italië|België|Oostenrijk
E|Wat wordt er van druiven gemaakt?|Wijn|Bier|Cider|Sake
E|Waar wordt bier vooral van gemaakt?|Gerst|Rijst|Aardappel|Druiven
E|Welk kruid hoort typisch bij pesto?|Basilicum|Peterselie|Dille|Rozemarijn
E|Wat is een kiwi aan de binnenkant meestal?|Groen|Oranje|Rood|Geel
E|Uit welk land komt de taco?|Mexico|Spanje|Brazilië|Argentinië
E|Wat voor soort voedsel is een cantharel?|Paddenstoel|Vis|Kaas|Groente
E|Welke noot zit in marsepein?|Amandel|Walnoot|Hazelnoot|Pinda
E|Welk vlees zit traditioneel in een Hollandse kroket?|Rundvlees|Kip|Vis|Lam
E|Wat is de hoofdingrediënt van friet?|Aardappel|Maïs|Rijst|Bloem
E|Wat is een pinda eigenlijk?|Een peulvrucht|Een noot van een boom|Een zaad van een bloem|Een graan
E|Welk land is bekend om de pastasoort spaghetti?|Italië|Griekenland|Spanje|Turkije
B|Wat is de hoofdstad van België?|Brussel|Antwerpen|Gent|Brugge
B|Wat is volgens de Grondwet de hoofdstad van Nederland?|Amsterdam|Den Haag|Rotterdam|Utrecht
B|In welke stad zetelt de Nederlandse regering?|Den Haag|Amsterdam|Rotterdam|Utrecht
B|Hoeveel provincies heeft Nederland?|Twaalf|Tien|Elf|Dertien
B|Hoeveel provincies heeft België?|Tien|Negen|Twaalf|Elf
B|Welke Nederlandse provincie heeft Leeuwarden als hoofdstad?|Friesland|Groningen|Drenthe|Overijssel
B|Op welke datum vieren we Koningsdag in Nederland?|27 april|30 april|5 mei|4 mei
B|Welke rivier stroomt door Antwerpen?|Schelde|Maas|Rijn|IJzer
B|Welk beroemd beeldje in Brussel stelt een plassend jongetje voor?|Manneken Pis|Atomium|Jeanneke Pis|Zinneke
B|Wat is het hoogste punt van het Europese deel van Nederland?|Vaalserberg|Amerongse Berg|Posbank|Holterberg
B|Welk Waddeneiland is het grootste van Nederland?|Texel|Terschelling|Vlieland|Ameland
B|Welke dam verbindt Noord-Holland met Friesland?|Afsluitdijk|Oosterscheldekering|Houtribdijk|Brouwersdam
B|Wat vieren we op 5 mei in Nederland?|Bevrijdingsdag|Koningsdag|Dodenherdenking|Prinsjesdag
B|Op welke dag in september is Prinsjesdag?|De derde dinsdag|De eerste maandag|De laatste vrijdag|De tweede woensdag
B|Welke Belgische stad staat bekend om zijn kanalen en wordt 'het Venetië van het Noorden' genoemd?|Brugge|Leuven|Luik|Namen
B|Welk bouwwerk werd voor de Wereldtentoonstelling van 1958 in Brussel gebouwd?|Atomium|Manneken Pis|Koninklijk Paleis|Berlaymont
B|Welke drie talen zijn officieel in België?|Nederlands, Frans en Duits|Nederlands, Frans en Engels|Frans, Duits en Luxemburgs|Nederlands en Frans alleen
B|Welke kleuren heeft de Nederlandse vlag van boven naar beneden?|Rood, wit, blauw|Blauw, wit, rood|Oranje, wit, blauw|Rood, blauw, wit
B|Welke kleuren heeft de Belgische vlag?|Zwart, geel, rood|Rood, wit, blauw|Zwart, rood, goud|Groen, wit, rood
B|In welke provincie ligt Maastricht?|Limburg|Noord-Brabant|Gelderland|Zeeland
B|Wat is de grootste stad van Vlaanderen?|Antwerpen|Gent|Brussel|Leuven
B|Wat is de hoofdstad van de provincie Noord-Brabant?|'s-Hertogenbosch|Eindhoven|Tilburg|Breda
B|Welk werk van Van Eyck hangt in de Sint-Baafskathedraal in Gent?|Het Lam Gods|De Nachtwacht|Het Melkmeisje|De Aardappeleters
B|Welke schilder maakte 'Meisje met de parel'?|Johannes Vermeer|Rembrandt van Rijn|Jan Steen|Pieter Bruegel
B|Hoe heet het nationale volkslied van Nederland?|Het Wilhelmus|De Brabançonne|Waar de blanke top der duinen|Het Vlaamse leeuw
B|Hoe heet het nationale volkslied van België?|De Brabançonne|Het Wilhelmus|De Vlaamse Leeuw|La Marseillaise
L|Hoeveel dagen heeft een schrikkeljaar?|366|365|364|367
L|Hoeveel minuten zitten er in een uur?|60|100|50|90
L|Hoeveel seconden zitten er in een minuut?|60|100|30|120
L|Welke kleur krijg je als je blauw en geel mengt?|Groen|Paars|Oranje|Bruin
L|Welke kleur krijg je als je rood en wit mengt?|Roze|Oranje|Paars|Bruin
L|Hoeveel dagen heeft de maand februari in een gewoon jaar?|28|29|30|31
L|Hoeveel weken zitten er in een jaar ongeveer?|52|48|50|56
L|Hoeveel zijden heeft een driehoek?|Drie|Vier|Vijf|Zes
L|Wat is de achtste maand van het jaar?|Augustus|Juli|September|Oktober
L|Hoeveel nullen heeft een miljoen?|Zes|Vijf|Zeven|Negen
L|Welke vorm heeft een stopbord in Nederland?|Achthoek|Driehoek|Cirkel|Vierkant
L|Hoeveel kleuren heeft een regenboog traditioneel?|Zeven|Vijf|Zes|Acht
L|Hoeveel centimeter zit er in een meter?|100|10|1000|50
L|Hoeveel gram zit er in een kilogram?|1000|100|500|10000
L|Wat is het Romeinse cijfer voor 10?|X|V|L|C
L|Wat is het Romeinse cijfer voor 50?|L|C|D|X
L|Hoeveel spelers zijn er nodig voor een potje schaak?|Twee|Eén|Drie|Vier
L|Hoeveel ogen heeft een dobbelsteen in totaal?|21|18|24|20
L|Welke dag komt na woensdag?|Donderdag|Dinsdag|Vrijdag|Zaterdag
L|Hoeveel uur zit er in een etmaal?|24|12|36|48
L|Hoe heet het jaarlijkse feest op 5 december in Nederland?|Sinterklaas|Kerstmis|Pasen|Koningsdag
L|Hoeveel kaarten zitten er in een standaard kaartspel zonder jokers?|52|54|48|50
L|Welke edelsteen is het hardst?|Diamant|Robijn|Saffier|Smaragd
L|Hoe lang ben je getrouwd bij een zilveren bruiloft?|25 jaar|10 jaar|40 jaar|50 jaar
L|Hoeveel jaar is een eeuw?|100|10|1000|50`;
  let QS = null;
  const questions = () => QS || (QS = RAW.trim().split('\n').map((l) => { const [c, q, ...a] = l.split('|'); return { c, q, a }; }));
  const SECS = 15, PER_ROUND = 10, PER_PLAYER = 5;

  // Kaartkleur en plaatje per categorie (viewBox 24, lijnen in currentColor).
  const CAT_COL = { A: '#3A78C9', G: '#A8743F', N: '#4E9F5E', S: '#D6453D', M: '#7B5CC8', F: '#E0679A', W: '#2E9C9A', T: '#22324F', E: '#EE8E33', B: '#C99A1E', L: '#55607A' };
  const CAT_ICON = {
    A: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c3 3 3 14 0 17M12 3.5c-3 3-3 14 0 17"/>',
    G: '<path d="M7 3.5h10M7 20.5h10M8 3.5c0 5 8 5.5 8 8.5s-8 3.5-8 8.5M16 3.5c0 5-8 5.5-8 8.5s8 3.5 8 8.5"/>',
    N: '<path d="M5 19C5 10 10 5 19.5 4.5 19.5 14 14 19 5 19z"/><path d="M5 19l8.5-8.5"/>',
    S: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5l3.6 2.6-1.4 4.2H9.8l-1.4-4.2z"/><path d="M12 3.5v4M15.6 10.1l4-1M14.2 14.3l2.4 3.6M9.8 14.3l-2.4 3.6M8.4 10.1l-4-1"/>',
    M: '<path d="M9 17.5V5.5l10-2v12"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/>',
    F: '<rect x="3.5" y="9" width="17" height="11" rx="1.5"/><path d="M3.5 9l16-4.5.8 3M8 7.7l2.6 3.3M13 6.3l2.6 3.3"/>',
    W: '<path d="M9.5 3.5h5M10.5 3.5v6l-5.5 9a1.6 1.6 0 0 0 1.4 2.4h11.2a1.6 1.6 0 0 0 1.4-2.4l-5.5-9v-6M7.5 15h9"/>',
    T: '<path d="M4 5.5h16v10H11l-4.5 3.5v-3.5H4z"/><path d="M8.5 12.5l2-5 2 5M9.2 11h2.6M14.5 9.5h2.5v3"/>',
    E: '<path d="M7 3.5v7a2 2 0 0 1-4 0v-7M5 3.5v17M16 20.5v-17c2.5 0 4 3 4 7h-4"/>',
    B: '<path d="M10 20.5l1-8h2l1 8z"/><path d="M12 11.5L6 5.5M12 11.5l6-6M12 11.5L6 17.5M12 11.5l6 6"/>',
    L: '<path d="M9 17.5h6M10 20.5h4M12 3.5a6 6 0 0 0-3.5 10.9c.4.4.5 1 .5 1.6v1.5h6V16c0-.6.1-1.2.5-1.6A6 6 0 0 0 12 3.5z"/>',
  };
  const OPT_COL = ['#D6453D', '#3A78C9', '#F2C641', '#4E9F5E'];

  const css = `
  .qz-card { width: min(100%, 560px); display: flex; flex-direction: column; gap: 14px; }
  .qz-qc { position: relative; border: 2px solid var(--ill-ink); border-radius: 14px; background: var(--p-paper); box-shadow: 0 5px 0 var(--ill-shadow); overflow: hidden; color: #231F2A; animation: qzDeal .4s var(--ease) both; }
  [data-theme="dark"] .qz-qc { box-shadow: 0 5px 0 rgba(0,0,0,.55); }
  @keyframes qzDeal { from { transform: translateY(14px) rotate(-2deg); opacity: 0; } to { transform: none; opacity: 1; } }
  .qz-head { display: flex; align-items: center; gap: 10px; padding: 10px 14px; background: var(--cc); border-bottom: 2px solid var(--ill-ink); color: #fff;
    background-image: radial-gradient(circle at 1px 1px, rgba(255,255,255,.18) 1.4px, transparent 1.8px); background-size: 10px 10px; }
  .qz-badge { flex: none; width: 34px; height: 34px; border-radius: 50%; background: var(--p-paper); border: 2px solid var(--ill-ink); display: grid; place-items: center; color: var(--cc); box-shadow: 0 2px 0 rgba(35,31,42,.35); }
  .qz-badge svg { width: 20px; height: 20px; stroke-width: 2.1; }
  .qz-cat { font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: .08em; text-shadow: 0 1.5px 0 rgba(35,31,42,.35); }
  .qz-num { margin-left: auto; font-size: 12px; font-weight: 750; padding: 3px 9px; border-radius: 99px; background: rgba(35,31,42,.28); white-space: nowrap; }
  .qz-body { padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 12px; }
  .qz-time { height: 12px; border-radius: 99px; background: var(--p-cream); border: 2px solid var(--ill-ink); overflow: hidden; }
  .qz-time i { display: block; height: 100%; width: 100%; background: var(--cc); transform-origin: left; background-image: repeating-linear-gradient(-45deg, rgba(255,255,255,.25) 0 5px, transparent 5px 10px); }
  .qz-time.low i { background-color: var(--p-red); }
  .qz-q { font-size: clamp(19px, 5vw, 23px); font-weight: 720; letter-spacing: -.02em; line-height: 1.3; margin: 0; min-height: 2.6em; text-wrap: balance; }
  .qz-opts { display: grid; gap: 9px; }
  .qz-opts button { display: flex; align-items: center; gap: 12px; min-height: 54px; padding: 9px 14px 9px 9px; border-radius: 11px; border: 2px solid var(--ill-ink); background: var(--p-paper); box-shadow: 0 3px 0 var(--ill-shadow); text-align: left; font-size: 15.5px; font-weight: 620; cursor: pointer; color: #231F2A; transition: background .15s, transform .08s, box-shadow .08s, opacity .2s; }
  [data-theme="dark"] .qz-opts button { box-shadow: 0 3px 0 rgba(0,0,0,.55); }
  .qz-opts button:hover { transform: translateY(-1px); background: #fff; }
  .qz-opts button:active { transform: translateY(2px); box-shadow: 0 1px 0 var(--ill-shadow); }
  .qz-opts button kbd { flex: none; width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; background: var(--oc); border: 2px solid var(--ill-ink); font: 800 13px var(--font); color: #fff; text-shadow: 0 1px 0 rgba(35,31,42,.4); }
  .qz-opts button:nth-child(3) kbd { color: #231F2A; text-shadow: none; }
  .qz-opts.locked button { pointer-events: none; }
  .qz-opts button.ok { background: #D7EFD9; animation: bump .35s var(--ease); }
  .qz-opts button.ok kbd { background: var(--p-green); color: #fff; }
  .qz-opts button.bad { background: #F7D3CF; animation: shake .35s; }
  .qz-opts button.bad kbd { background: var(--p-red); color: #fff; }
  .qz-opts button.dim { background: #E6DDCB; color: #7D7484; box-shadow: none; transform: translateY(2px); }
  .qz-opts button.dim kbd { opacity: .45; }
  .qz-fb { min-height: 40px; display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 14px; color: var(--muted); }
  .qz-fb b.ok { color: var(--ok); } .qz-fb b.bad { color: var(--bad); }
  .qz-fb .gain { font-weight: 800; color: #231F2A; padding: 3px 10px; border-radius: 99px; background: var(--p-yellow); border: 2px solid var(--ill-ink); animation: pop .3s var(--ease); }
  .qz-pass { display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; width: min(100%, 420px); padding: 26px 20px; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); box-shadow: var(--shadow-sm); animation: rise .3s var(--ease); }
  .qz-pass .av { width: 64px; height: 64px; border-radius: 50%; display: grid; place-items: center; font-size: 34px; }
  .qz-pass h3 { margin: 0; font-size: 19px; letter-spacing: -.02em; }
  .qz-pass p { margin: 0; color: var(--muted); font-size: 14px; }
  .qz-board { width: 100%; display: flex; flex-direction: column; gap: 6px; }
  .qz-board div { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-radius: 11px; background: var(--surface-2); font-size: 14px; text-align: left; }
  .qz-board div.me { box-shadow: inset 0 0 0 1.5px var(--accent); }
  .qz-board div b { margin-left: auto; font-variant-numeric: tabular-nums; }
  .qz-board div i { width: 8px; height: 8px; border-radius: 50%; flex: none; }
  .qz-who { display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--muted); } .qz-who b { color: var(--ink); }
  .qz-who i { width: 10px; height: 10px; border-radius: 50%; }
  `;

  App.register({
    id: 'quiz', name: 'Quiz', cat: 'Kennis',
    desc: 'Tien vragen, vijftien seconden per vraag. Snel en goed = veel punten.',
    tags: 'quiz trivia kennis vragen partyspel',
    badge: 'Nieuw',
    daily: true,
    score: { unit: 'points', better: 'max' },
    players: { min: 1, max: 8 },
    icon: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4 3.5V16h-.5A1.5 1.5 0 0 1 4 14.5z"/><path d="M10 8.3a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6.9v.4M12 13.4h.01"/>',
    bestLabel: (s) => { const v = s.get('best:pts', null); return v != null ? v + ' punten' : null; },
    help: `<p>Beantwoord tien meerkeuzevragen uit allerlei categorieën. Je hebt <b>15 seconden</b> per vraag.</p>
      <ul><li>Goed antwoord: 100 punten plus een snelheidsbonus tot 100.</li><li>Meerdere goed op rij: extra reeksbonus.</li>
      <li>Kies met een tik of met de toetsen 1 tot en met 4.</li>
      <li>Samen spelen: om de beurt een vraag, met een tussenscherm wie er aan de beurt is.</li></ul>`,
    css,
    mount(root, ctx) {
      const { h } = ctx;
      const local = ctx.mode === 'local' && ctx.players && ctx.players.length >= 2;
      const players = local ? ctx.players : [null];
      const total = local ? players.length * PER_PLAYER : PER_ROUND;
      // vragen kiezen: willekeurig, niet twee keer dezelfde categorie achter elkaar
      const pool = ctx.shuffle(questions().slice());
      const set = [];
      while (set.length < total && pool.length) {
        const last = set.length ? set[set.length - 1].c : null;
        let k = pool.findIndex((q) => q.c !== last);
        if (k < 0) k = 0;
        set.push(pool.splice(k, 1)[0]);
      }
      const score = players.map(() => 0), streak = players.map(() => 0), right = players.map(() => 0);
      let qi = 0, bestStreak = 0;
      const box = h('div', { style: { display: 'contents' } });
      root.append(box);
      let bar = null;
      if (!local) {
        bar = ctx.bar([{ key: 'q', label: 'Vraag', value: '1 / ' + total }, { key: 'p', label: 'Punten', value: 0, hl: true }, { key: 's', label: 'Reeks', value: 0 }]);
        root.insertBefore(bar, box);
      }
      let keyFn = null, token = 0;
      ctx.keys((e) => { if (keyFn) keyFn(e); });

      next();

      function next() {
        if (qi >= set.length) return end();
        if (local) pass(); else ask();
      }
      function board(hl) {
        const order = players.map((_, i) => i).sort((a, b) => score[b] - score[a]);
        return h('div', { class: 'qz-board' }, order.map((i) => h('div', { class: i === hl ? 'me' : '' }, h('i', { style: { background: players[i].color } }), h('span', null, players[i].avatar), players[i].name, h('b', null, score[i]))));
      }
      function pass() {
        const pi = qi % players.length, p = players[pi];
        keyFn = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ask(); } };
        box.replaceChildren(h('div', { class: 'qz-pass' },
          h('div', { class: 'av', style: { background: p.color + '22' } }, p.avatar),
          h('h3', null, qi === 0 ? p.name + ' begint' : p.name + ' is aan de beurt'),
          h('p', null, 'Vraag ' + (qi + 1) + ' van ' + total + ' · ' + CATS[set[qi].c]),
          qi > 0 ? board(pi) : null,
          h('button', { class: 'btn primary block', onclick: ask }, 'Ik ben er klaar voor')));
      }
      function ask() {
        const my = ++token;
        const pi = local ? qi % players.length : 0, p = players[pi];
        const q = set[qi];
        const opts = ctx.shuffle(q.a.map((t, i) => ({ t, ok: i === 0 })));
        let answered = false;
        const started = performance.now();
        const timeEl = h('div', { class: 'qz-time' }, h('i'));
        const fb = h('div', { class: 'qz-fb' });
        const optsEl = h('div', { class: 'qz-opts' }, opts.map((o, i) => (o.el = h('button', { onclick: () => answer(i), style: { '--oc': OPT_COL[i % 4] } }, h('kbd', null, i + 1), h('span', null, o.t)))));
        const card = h('div', { class: 'qz-card', style: { '--cc': CAT_COL[q.c] || CAT_COL.L } },
          local ? h('div', { class: 'qz-who' }, h('i', { style: { background: p.color } }), h('span', null, h('b', null, p.name), ' · ' + score[pi] + ' punten')) : null,
          h('div', { class: 'qz-qc' },
            h('div', { class: 'qz-head' }, h('span', { class: 'qz-badge' }, ctx.svg(CAT_ICON[q.c] || CAT_ICON.L)), h('span', { class: 'qz-cat' }, CATS[q.c]), h('span', { class: 'qz-num' }, (qi + 1) + ' / ' + total)),
            h('div', { class: 'qz-body' }, timeEl, h('div', { class: 'qz-q' }, q.q))),
          optsEl, fb);
        box.replaceChildren(card);
        if (bar) bar.set('q', qi + 1 + ' / ' + total);
        keyFn = (e) => { if (/^[1-4]$/.test(e.key)) answer(+e.key - 1); };
        const tick = ctx.interval(() => {
          if (my !== token) { clearInterval(tick); return; }
          if (answered) return;
          const left = Math.max(0, SECS - (performance.now() - started) / 1000);
          timeEl.firstChild.style.transform = `scaleX(${left / SECS})`;
          timeEl.classList.toggle('low', left <= 4);
          if (left <= 0) answer(-1);
        }, 50);
        function answer(i) {
          if (answered || my !== token) return;
          answered = true; clearInterval(tick);
          const left = Math.max(0, SECS - (performance.now() - started) / 1000);
          const good = i >= 0 && opts[i].ok;
          optsEl.classList.add('locked');
          opts.forEach((o, k) => { if (o.ok) o.el.classList.add('ok'); else if (k === i) o.el.classList.add('bad'); else o.el.classList.add('dim'); });
          let gain = 0;
          if (good) {
            streak[pi]++; right[pi]++; bestStreak = Math.max(bestStreak, streak[pi]);
            const speed = Math.round((left / SECS) * 100), bonus = streak[pi] >= 2 ? Math.min(100, (streak[pi] - 1) * 25) : 0;
            gain = 100 + speed + bonus; score[pi] += gain;
            ctx.sfx.good(); ctx.vibrate(10);
            fb.replaceChildren(h('span', null, h('b', { class: 'ok' }, 'Goed! '), 'Snelheid +' + speed + (bonus ? ' · reeks +' + bonus : '')), h('span', { class: 'gain' }, '+' + gain));
          } else {
            streak[pi] = 0; ctx.sfx.bad(); ctx.vibrate(25);
            fb.replaceChildren(h('span', null, h('b', { class: 'bad' }, i < 0 ? 'Tijd is om. ' : 'Helaas. '), 'Het antwoord is ', h('b', null, q.a[0]), '.'));
          }
          if (bar) { bar.set('p', score[0]); bar.set('s', streak[0]); }
          const nextBtn = h('button', { class: 'btn sm primary', onclick: go }, qi + 1 >= set.length ? 'Uitslag' : 'Volgende', ctx.icon('arrowR'));
          fb.appendChild(nextBtn);
          let moved = false;
          function go() { if (moved || my !== token) return; moved = true; qi++; next(); }
          keyFn = (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); go(); } };
          ctx.timeout(go, good ? 1800 : 2800);
        }
      }
      function end() {
        keyFn = null;
        if (!local) {
          const pts = score[0], nb = ctx.best('pts') != null & ctx.setBest('pts', pts, 'max');
          ctx.finish({ win: right[0] >= total / 2, score: pts, title: right[0] === total ? 'Alles goed!' : right[0] >= 7 ? 'Sterk gespeeld' : right[0] >= 5 ? 'Goed gedaan' : 'Volgende keer beter', text: right[0] + ' van de ' + total + ' vragen goed.', stats: [['Punten', pts, nb], ['Goed', right[0] + ' / ' + total], ['Langste reeks', bestStreak]] });
          return;
        }
        const ranking = players.map((_, i) => i).sort((a, b) => score[b] - score[a]);
        const top = score[ranking[0]], tied = ranking.filter((i) => score[i] === top);
        const winner = tied.length > 1 ? -1 : ranking[0];
        box.replaceChildren(h('div', { class: 'qz-pass' }, h('h3', null, 'Eindstand'), board(winner)));
        ctx.finish({
          win: true, winner, ranking, points: score.slice(), score: top,
          title: winner < 0 ? 'Gelijkspel' : players[winner].name + ' wint',
          text: winner < 0 ? tied.map((i) => players[i].name).join(' en ') + ' delen de eerste plaats met ' + top + ' punten.' : 'Met ' + top + ' punten en ' + right[winner] + ' van de ' + PER_PLAYER + ' vragen goed.',
          stats: ranking.map((i) => [players[i].name + ' · ' + right[i] + '/' + PER_PLAYER + ' goed', score[i]]),
        });
      }
    },
  });
})();
