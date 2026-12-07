(function () {
  const CATS = { A: 'Aardrijkskunde', G: 'Geschiedenis', N: 'Natuur', S: 'Sport', M: 'Muziek', F: 'Film & tv', W: 'Wetenschap', T: 'Taal', E: 'Eten', B: 'Nederland & België', L: 'Algemeen', K: 'Kunst & boeken', R: 'Ruimte', Z: 'Lichaam', V: 'Techniek', D: 'Dieren' };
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
L|Hoeveel jaar is een eeuw?|100|10|1000|50
A|Wat is de hoofdstad van Italië?|Rome|Milaan|Napels|Turijn
A|Wat is de hoofdstad van Zweden?|Stockholm|Göteborg|Malmö|Uppsala
A|Wat is de hoofdstad van Denemarken?|Kopenhagen|Aarhus|Odense|Oslo
A|Wat is de hoofdstad van Finland?|Helsinki|Turku|Tampere|Tallinn
A|Wat is de hoofdstad van Oostenrijk?|Wenen|Salzburg|Innsbruck|Graz
A|Wat is de hoofdstad van Polen?|Warschau|Krakau|Gdańsk|Wrocław
A|Wat is de hoofdstad van Hongarije?|Boedapest|Debrecen|Wenen|Praag
A|Wat is de hoofdstad van Tsjechië?|Praag|Brno|Bratislava|Wenen
A|Wat is de hoofdstad van Argentinië?|Buenos Aires|Córdoba|Rosario|Montevideo
A|Wat is de hoofdstad van Kenia?|Nairobi|Mombasa|Kampala|Dar es Salaam
A|Wat is de hoofdstad van India?|New Delhi|Mumbai|Kolkata|Bangalore
A|Wat is de hoofdstad van China?|Peking|Shanghai|Hongkong|Kanton
A|Wat is de hoofdstad van Brazilië?|Brasília|Rio de Janeiro|São Paulo|Salvador
A|Wat is de hoofdstad van de Verenigde Staten?|Washington D.C.|New York|Los Angeles|Chicago
A|Wat is de hoofdstad van Rusland?|Moskou|Sint-Petersburg|Kiev|Minsk
A|Welke rivier stroomt door Londen?|Theems|Seine|Donau|Tyne
A|Welke rivier stroomt door zowel Wenen als Boedapest?|Donau|Rijn|Elbe|Wolga
A|Wat is de langste rivier van Afrika?|Nijl|Kongo|Niger|Zambezi
A|In welk land ligt de stad Marrakesh?|Marokko|Egypte|Tunesië|Algerije
A|Welk land heeft als enige een nationale vlag die niet rechthoekig of vierkant is?|Nepal|Bhutan|Zwitserland|Vaticaanstad
A|Op welk continent ligt Mongolië?|Azië|Europa|Afrika|Oceanië
A|Welke oceaan ligt tussen Afrika en Australië?|Indische Oceaan|Grote Oceaan|Atlantische Oceaan|Noordelijke IJszee
A|Wat is de hoogste berg van Afrika?|Kilimanjaro|Mount Kenya|Toubkal|Mount Stanley
A|Welk land wordt ook wel het land van de rijzende zon genoemd?|Japan|China|Thailand|Zuid-Korea
A|In welk land ligt Kaap de Goede Hoop?|Zuid-Afrika|Namibië|Australië|Chili
A|Welke grote stad ligt zowel in Europa als in Azië?|Istanboel|Caïro|Athene|Moskou
A|In welke zee blijf je door het vele zout gemakkelijk drijven?|Dode Zee|Rode Zee|Noordzee|Oostzee
G|Wie was de eerste keizer van het Romeinse Rijk?|Augustus|Julius Caesar|Nero|Caligula
G|In welk jaar werd de Berlijnse Muur gebouwd?|1961|1945|1953|1968
G|Welke Franse heldin stierf in 1431 op de brandstapel?|Jeanne d'Arc|Marie Antoinette|Marie Curie|Catharina de' Medici
G|Het graf van welke farao werd in 1922 vrijwel ongeschonden gevonden?|Toetanchamon|Ramses II|Cheops|Achnaton
G|Welke Amerikaanse president schafte de slavernij af tijdens de Burgeroorlog?|Abraham Lincoln|George Washington|Thomas Jefferson|Ulysses S. Grant
G|Wie leidde de Indiase onafhankelijkheidsbeweging met geweldloos verzet?|Mahatma Gandhi|Jawaharlal Nehru|Nelson Mandela|Martin Luther King
G|Welke Zuid-Afrikaan zat 27 jaar gevangen en werd daarna president?|Nelson Mandela|Desmond Tutu|Thabo Mbeki|Steve Biko
G|Welke Amerikaanse dominee hield de toespraak 'I have a dream'?|Martin Luther King|Malcolm X|Barack Obama|Jesse Jackson
G|In welk jaar werd de Republiek der Nederlanden officieel onafhankelijk bij de Vrede van Münster?|1648|1568|1588|1672
G|In welk jaar begon de Tachtigjarige Oorlog volgens de gangbare telling?|1568|1500|1600|1648
G|Wie wordt de Vader des Vaderlands genoemd?|Willem van Oranje|Johan de Witt|Michiel de Ruyter|Lodewijk Napoleon
G|In welke stad werd Willem van Oranje in 1584 vermoord?|Delft|Den Haag|Leiden|Breda
G|Welk jaar staat in Nederland bekend als het Rampjaar?|1672|1572|1795|1813
G|Welke Portugese ontdekkingsreiziger bereikte in 1498 als eerste Europeaan India over zee?|Vasco da Gama|Christoffel Columbus|James Cook|Abel Tasman
G|Welk wereldwonder uit de oudheid bestaat nog steeds?|De piramide van Cheops|De vuurtoren van Alexandrië|De hangende tuinen van Babylon|Het beeld van Zeus
G|Wie bereikte in 1911 als eerste de Zuidpool?|Roald Amundsen|Robert Scott|Ernest Shackleton|Fridtjof Nansen
G|Welke veldheer uit Carthago trok met olifanten over de Alpen?|Hannibal|Scipio|Julius Caesar|Alexander de Grote
G|Welk land verklaarde zich in 1830 onafhankelijk van het Verenigd Koninkrijk der Nederlanden?|België|Luxemburg|Indonesië|Suriname
G|In welk jaar werd Suriname onafhankelijk?|1975|1954|1962|1980
G|Met welk schip voeren de Pilgrim Fathers in 1620 naar Amerika?|Mayflower|Santa Maria|Batavia|Endeavour
N|Hoeveel poten heeft een kreeft?|Tien|Acht|Zes|Twaalf
N|Welk gestreept dier hoort bij de paardachtigen?|Zebra|Okapi|Tapir|Giraffe
N|Hoe heet een jonge koe?|Kalf|Veulen|Lam|Big
N|Hoe heet een jong paard?|Veulen|Kalf|Big|Lam
N|Hoe heet een jong varken?|Big|Lam|Kalf|Welp
N|Hoe heet het nest van een eekhoorn?|Kobel|Hol|Burcht|Leger
N|Hoe heet het hol van een das?|Burcht|Kobel|Leger|Nest
N|Welke naaldboom verliest in de herfst zijn naalden?|Lariks|Den|Spar|Taxus
N|Waaruit groeit een tulp in de tuin meestal?|Een bol|Een knol|Een stek|Een wortelstok
N|Welke vogel is het symbool van vrede?|Duif|Zwaan|Ooievaar|Adelaar
N|Hoeveel ogen heeft een spin meestal?|Acht|Twee|Zes|Vier
N|Welk dier slaapt ondersteboven hangend?|Vleermuis|Uil|Eekhoorn|Koala
N|Wat is de grootste vogel ter wereld?|Struisvogel|Albatros|Condor|Emoe
N|Welke stof maakt bladeren groen?|Bladgroen|Melanine|Caroteen|Hemoglobine
N|Welk insect houden imkers voor de honing?|Honingbij|Wesp|Hommel|Mier
N|Hoe heten de witte bloemetjes met een geel hart die vaak in gazons groeien?|Madeliefjes|Boterbloemen|Paardenbloemen|Klaprozen
N|Wat doen veel zwaluwen in de herfst?|Naar het zuiden trekken|Een winterslaap houden|Van kleur veranderen|Een nest onder de grond graven
S|Hoeveel holes heeft een standaard golfbaan?|18|9|12|21
S|In welke sport maak je een 'slam dunk'?|Basketbal|Volleybal|Tennis|Handbal
S|Hoe lang is een olympisch zwembad?|50 meter|25 meter|100 meter|75 meter
S|Hoe lang is een halve marathon ongeveer?|21,1 km|10 km|25 km|30 km
S|Welk land werd in 2010 wereldkampioen voetbal?|Spanje|Nederland|Duitsland|Brazilië
S|Welk land werd in 2014 wereldkampioen voetbal?|Duitsland|Argentinië|Brazilië|Spanje
S|Welk land werd in 2018 wereldkampioen voetbal?|Frankrijk|Kroatië|België|Engeland
S|Welk land werd in 2022 wereldkampioen voetbal?|Argentinië|Frankrijk|Marokko|Kroatië
S|Hoeveel spelers per team staan er bij ijshockey tegelijk op het ijs, de keeper meegerekend?|Zes|Vijf|Zeven|Elf
S|Op welke ondergrond wordt het tennistoernooi Roland Garros gespeeld?|Gravel|Gras|Hardcourt|Tapijt
S|Hoe heet de schaatstocht langs elf Friese steden?|Elfstedentocht|Ronde van Friesland|Hollandse Schaatsdag|Waddentocht
S|In welke sport werd Max Verstappen wereldkampioen?|Formule 1|Rally|Motorcross|Wielrennen
S|In welke sport werd Sven Kramer wereldberoemd?|Schaatsen|Wielrennen|Zwemmen|Atletiek
S|Hoeveel punten is een rode bal waard bij snooker?|Eén|Twee|Vijf|Zeven
S|Hoeveel spelers telt een rugbyteam (rugby union) op het veld?|Vijftien|Elf|Dertien|Twaalf
S|Hoe heet de stand bij tennis als beide spelers op 40 staan?|Deuce|Love|Advantage|Tiebreak
M|Hoeveel snaren heeft een viool?|Vier|Vijf|Zes|Drie
M|Welke band nam 'Bohemian Rhapsody' op?|Queen|The Beatles|ABBA|Pink Floyd
M|Welke zangeres scoorde een wereldhit met 'Like a Prayer'?|Madonna|Whitney Houston|Cher|Kylie Minogue
M|Uit welk land kwam Johann Strauss, de componist van 'An der schönen blauen Donau'?|Oostenrijk|Duitsland|Hongarije|Tsjechië
M|Wat betekent 'piano' als aanwijzing in bladmuziek?|Zacht|Hard|Snel|Langzaam
M|Welke componist schreef 'Für Elise'?|Ludwig van Beethoven|Wolfgang Amadeus Mozart|Frédéric Chopin|Johann Sebastian Bach
M|Met welk lied won Duncan Laurence in 2019 het Eurovisiesongfestival?|Arcade|Calm After the Storm|Birds|Grow
M|In welke stad werd het Eurovisiesongfestival van 2021 gehouden?|Rotterdam|Amsterdam|Turijn|Tel Aviv
M|Welke componist reisde al als wonderkind door Europa en schreef 'Eine kleine Nachtmusik'?|Wolfgang Amadeus Mozart|Joseph Haydn|Franz Schubert|Gustav Mahler
M|Welk instrument bespeelde Jimi Hendrix?|Elektrische gitaar|Drums|Piano|Saxofoon
M|Welke band bestond uit John, Paul, George en Ringo?|The Beatles|The Rolling Stones|The Who|The Kinks
M|Wat is een duet?|Een stuk voor twee uitvoerders|Een stuk voor één zanger|Een stuk voor vier strijkers|Een langzame dans
M|Hoe heet het stokje waarmee een dirigent het orkest leidt?|Dirigeerstok|Strijkstok|Trommelstok|Plectrum
M|Waarmee bespeel je een viool meestal?|Een strijkstok|Een plectrum|Een hamertje|Een trommelstok
M|Welke muziekstijl komt oorspronkelijk uit Jamaica?|Reggae|Tango|Flamenco|Polka
M|Welke Britse zanger scoorde een wereldhit met 'Shape of You'?|Ed Sheeran|Harry Styles|Sam Smith|Lewis Capaldi
F|Hoe heet de grijze tovenaar die Frodo helpt in 'The Lord of the Rings'?|Gandalf|Perkamentus|Merlijn|Radagast
F|Wie is het schoolhoofd van Zweinstein in de eerste Harry Potter-boeken?|Albus Perkamentus|Severus Sneep|Minerva Anderling|Rubeus Hagrid
F|Welk dier is Nijntje?|Een konijn|Een beer|Een kat|Een muis
F|Wie bedacht Nijntje?|Dick Bruna|Annie M.G. Schmidt|Paul Biegel|Max Velthuijs
F|Hoe heet de honingetende beer uit het Honderd Bunderbos?|Winnie de Poeh|Paddington|Baloe|Bolke
F|Welke kleur heeft de Pink Panther?|Roze|Paars|Rood|Oranje
F|Hoe heet de prinses in de Disneyfilm 'Aladdin'?|Jasmine|Ariël|Belle|Mulan
F|In welke Pixar-film is een clownvis de hoofdpersoon?|Finding Nemo|Shark Tale|The Little Mermaid|Ice Age
F|Hoe heet de zeemeermin in de Disneyfilm 'De kleine zeemeermin'?|Ariël|Elsa|Moana|Aurora
F|Hoe heet het ruimteschip van Han Solo in 'Star Wars'?|Millennium Falcon|Enterprise|Death Star|Nostromo
F|Welke superheld heet in het dagelijks leven Peter Parker?|Spider-Man|Batman|Superman|Iron Man
F|Welke acteur speelde Jack in de film 'Titanic' uit 1997?|Leonardo DiCaprio|Brad Pitt|Tom Cruise|Matt Damon
F|In welke stad speelt de televisieserie 'Friends' zich af?|New York|Los Angeles|Chicago|Boston
F|Welke film van Marleen Gorris won in 1996 de Oscar voor beste niet-Engelstalige film?|Antonia|Karakter|Zwartboek|Soldaat van Oranje
F|Welke stripheld schiet sneller dan zijn schaduw?|Lucky Luke|Kuifje|Asterix|Robbedoes
F|Welke Disneyfiguur is een eend in een matrozenpakje?|Donald Duck|Dagobert Duck|Guus Geluk|Willie Wortel
F|Welke oom van Donald Duck zwemt graag in zijn geldpakhuis?|Dagobert Duck|Gijs Gans|Guus Geluk|Willie Wortel
F|Hoe heten de drie neefjes van Donald Duck?|Kwik, Kwek en Kwak|Tik, Tak en Tuk|Guus, Gijs en Gerrit|Knabbel, Babbel en Bobbel
F|In welk land speelt het verhaal van Heidi zich af?|Zwitserland|Oostenrijk|Duitsland|Noorwegen
W|Wat is het scheikundig symbool van zilver?|Ag|Au|Si|Zi
W|Wat is het scheikundig symbool van natrium?|Na|N|Nt|So
W|Welk gas geven planten af bij fotosynthese?|Zuurstof|Koolstofdioxide|Stikstof|Waterstof
W|Wat is de chemische formule van koolstofdioxide?|CO2|CO|C2O|H2O
W|Bij hoeveel graden Fahrenheit kookt water op zeeniveau?|212|100|180|32
W|Welke wetenschapper beschreef de zwaartekracht, volgens het verhaal na een vallende appel?|Isaac Newton|Galileo Galilei|Albert Einstein|Johannes Kepler
W|Wie won als eerste vrouw een Nobelprijs?|Marie Curie|Rosalind Franklin|Lise Meitner|Ada Lovelace
W|Wat is 15 procent van 200?|30|15|20|35
W|Hoeveel graden zijn de drie hoeken van een driehoek samen?|180|90|360|270
W|Wat is het kleinste priemgetal?|2|1|3|0
W|Hoe heet een getal dat alleen deelbaar is door 1 en door zichzelf?|Priemgetal|Kwadraat|Breuk|Even getal
W|Wat meet een barometer?|Luchtdruk|Temperatuur|Windsnelheid|Neerslag
W|Welk metaal is bij kamertemperatuur vloeibaar?|Kwik|Lood|Tin|Aluminium
W|Wat is de hardste natuurlijke stof?|Diamant|Graniet|IJzer|Kwarts
W|Uit hoeveel atomen bestaat een watermolecuul?|Drie|Twee|Vier|Vijf
T|Wat is het meervoud van 'stad'?|Steden|Stadden|Stads|Staden
T|Wat is het meervoud van 'schip'?|Schepen|Schippen|Schips|Schipen
T|Wat is de verleden tijd van 'vliegen' (ik)?|Vloog|Vliegde|Vlieg|Gevlogen
T|Wat is de verleden tijd van 'denken' (ik)?|Dacht|Denkte|Dachte|Gedacht
T|Wat is het tegenovergestelde van 'zwaar'?|Licht|Dik|Hard|Groot
T|Wat betekent 'de kat uit de boom kijken'?|Eerst afwachten hoe iets loopt|Een kat redden|Lui zijn|Iets stiekem doen
T|Wat betekent 'iets voor een appel en een ei kopen'?|Iets heel goedkoop kopen|Boodschappen doen|Gezond eten|Iets ruilen
T|Wat betekent 'de spijker op zijn kop slaan'?|Precies zeggen hoe het zit|Iets kapotmaken|Hard werken|Boos worden
T|Wat betekent 'boter op je hoofd hebben'?|Zelf doen wat je een ander verwijt|Erg verlegen zijn|Veel geld hebben|Ziek zijn
T|Wat betekent 'een oogje in het zeil houden'?|Opletten|Gaan zeilen|Slapen|Knipogen
T|Hoe heet een woord met de tegengestelde betekenis?|Antoniem|Synoniem|Homoniem|Pseudoniem
T|Wat is het verkleinwoord van 'koning'?|Koninkje|Koningje|Koninggetje|Koningtje
T|Welk leesteken staat aan het eind van een uitroep?|Uitroepteken|Vraagteken|Komma|Puntkomma
T|In welke taal betekent 'gracias' dank je?|Spaans|Italiaans|Portugees|Frans
T|In welke taal betekent 'danke' dank je?|Duits|Zweeds|Engels|Pools
T|Wat is de juiste spelling?|Enthousiast|Entousiast|Enthoesiast|Enthousiats
E|Uit welk land komt de kaas parmezaan?|Italië|Frankrijk|Zwitserland|Spanje
E|Uit welk land komt feta?|Griekenland|Turkije|Italië|Bulgarije
E|Uit welk land komt camembert?|Frankrijk|België|Zwitserland|Italië
E|In welke Nederlandse stad werd de stroopwafel volgens de overlevering bedacht?|Gouda|Edam|Leiden|Delft
E|Waarvan wordt popcorn gemaakt?|Maïs|Rijst|Tarwe|Gerst
E|Welke vrucht is het hoofdingrediënt van ketchup?|Tomaat|Paprika|Aardbei|Rode biet
E|Waarvan wordt boter gemaakt?|Room|Olie|Kaas|Eieren
E|Welke vis eten veel Nederlanders rauw met uitjes?|Haring|Kabeljauw|Zalm|Makreel
E|Welke specerij geeft kerriepoeder vooral zijn gele kleur?|Kurkuma|Saffraan|Paprika|Kaneel
E|Uit welk land komt goulash?|Hongarije|Polen|Oostenrijk|Roemenië
E|Welk Gents gerecht is een romige soep of stoofpot met kip of vis?|Waterzooi|Stoemp|Stoofvlees|Hutspot
E|Welke stamppot bestaat uit aardappelen, wortels en uien?|Hutspot|Zuurkool|Boerenkool|Andijviestamppot
E|Wat eten veel Nederlanders traditioneel op oudejaarsavond?|Oliebollen|Pepernoten|Paasbrood|Tompoucen
E|Welke vrucht heeft zijn zaadjes aan de buitenkant?|Aardbei|Framboos|Kers|Druif
E|Van welke vis komt echte kaviaar?|Steur|Zalm|Kabeljauw|Tonijn
E|Wat is wasabi?|Een scherpe groene pasta|Een soort rijst|Een zoete saus|Een Japanse noedel
E|Uit welk land komt de bratwurst?|Duitsland|Oostenrijk|Polen|Zwitserland
E|Wat laat brooddeeg rijzen?|Gist|Zout|Suiker|Boter
B|Wat is de hoofdstad van de provincie Gelderland?|Arnhem|Nijmegen|Apeldoorn|Ede
B|Wat is de hoofdstad van de provincie Overijssel?|Zwolle|Enschede|Deventer|Hengelo
B|Wat is de hoofdstad van de provincie Zeeland?|Middelburg|Vlissingen|Goes|Terneuzen
B|Wat is de hoofdstad van de provincie Drenthe?|Assen|Emmen|Meppel|Hoogeveen
B|Wat is de hoofdstad van de provincie Noord-Holland?|Haarlem|Amsterdam|Alkmaar|Zaandam
B|Wat is de hoofdstad van de provincie Zuid-Holland?|Den Haag|Rotterdam|Leiden|Dordrecht
B|Wat is de hoofdstad van de provincie Flevoland?|Lelystad|Almere|Dronten|Emmeloord
B|Wat is de hoofdstad van de Belgische provincie Limburg?|Hasselt|Genk|Tongeren|Maaseik
B|Welke stad is de hoofdstad van Wallonië?|Namen|Luik|Charleroi|Bergen
B|Wie is sinds 2013 koning van Nederland?|Willem-Alexander|Willem III|Bernhard|Constantijn
B|Wie is sinds 2013 koning der Belgen?|Filip|Albert II|Boudewijn|Leopold III
B|Welke rivier stroomt door Maastricht?|Maas|Rijn|Schelde|IJssel
B|Hoe heet het parlement van Nederland?|Staten-Generaal|Bondsdag|Kamer van Volksvertegenwoordigers|Lagerhuis
B|Hoeveel zetels heeft de Tweede Kamer?|150|75|100|225
B|Hoeveel zetels heeft de Eerste Kamer?|75|150|50|100
B|Op welke datum is de Nationale Dodenherdenking in Nederland?|4 mei|5 mei|27 april|11 november
B|In welke stad staat het Rijksmuseum?|Amsterdam|Den Haag|Rotterdam|Utrecht
B|In welke stad staat het Mauritshuis?|Den Haag|Amsterdam|Delft|Haarlem
B|Op welke datum is de nationale feestdag van België?|21 juli|11 juli|15 november|27 september
B|Welke stripheld werd bedacht door de Belgische tekenaar Hergé?|Kuifje|Suske|Lucky Luke|Robbedoes
L|Hoeveel uur zitten er in een dag?|24|12|36|48
L|Hoeveel maanden van het jaar hebben 31 dagen?|Zeven|Zes|Vijf|Acht
L|Hoeveel jaar is een decennium?|10|100|5|12
L|Hoeveel is een dozijn?|12|10|20|6
L|Welke kleur krijg je als je rood en geel mengt?|Oranje|Groen|Paars|Bruin
L|Welke kleur krijg je als je rood en blauw mengt?|Paars|Groen|Oranje|Geel
L|Hoeveel ogen staan er in totaal op een gewone dobbelsteen?|21|18|24|36
L|Wat is het alarmnummer in Nederland en België?|112|911|999|110
L|Hoeveel zijden heeft een achthoek?|Acht|Zes|Tien|Twaalf
L|Hoeveel minuten duurt een kwartier?|15|20|25|10
L|Hoeveel hoeken heeft een vierkant?|Vier|Drie|Vijf|Zes
L|Hoeveel dagen heeft de maand april?|30|31|28|29
K|Wie schilderde de 'Mona Lisa'?|Leonardo da Vinci|Michelangelo|Rafaël|Rembrandt van Rijn
K|Wie schilderde 'De sterrennacht'?|Vincent van Gogh|Claude Monet|Pablo Picasso|Paul Gauguin
K|Welke schilder sneed een deel van zijn eigen oor af?|Vincent van Gogh|Pablo Picasso|Salvador Dalí|Edvard Munch
K|Wie schilderde 'De schreeuw'?|Edvard Munch|Vincent van Gogh|Gustav Klimt|Egon Schiele
K|Welke schilder maakte 'Het melkmeisje'?|Johannes Vermeer|Rembrandt van Rijn|Jan Steen|Frans Hals
K|Welke Spaanse kunstenaar schilderde 'Guernica'?|Pablo Picasso|Salvador Dalí|Joan Miró|Francisco Goya
K|Welke schilder is beroemd om zijn smeltende klokken?|Salvador Dalí|René Magritte|Pablo Picasso|Piet Mondriaan
K|Welke Nederlandse kunstenaar schilderde vlakken in rood, geel en blauw tussen zwarte lijnen?|Piet Mondriaan|Karel Appel|Kees van Dongen|M.C. Escher
K|Welke Nederlandse kunstenaar is beroemd om onmogelijke trappen en in elkaar passende figuren?|M.C. Escher|Piet Mondriaan|Karel Appel|Vincent van Gogh
K|Wie beschilderde het plafond van de Sixtijnse Kapel?|Michelangelo|Leonardo da Vinci|Rafaël|Donatello
K|In welk museum hangt de 'Mona Lisa'?|Het Louvre|Het Rijksmuseum|Het Prado|De Uffizi
K|Wie schreef 'Romeo en Julia'?|William Shakespeare|Charles Dickens|Jane Austen|Oscar Wilde
K|Wie schreef 'Max Havelaar' onder het pseudoniem Multatuli?|Eduard Douwes Dekker|Gerard Reve|Harry Mulisch|Willem Frederik Hermans
K|Wie schreef de verhaaltjes over Jip en Janneke?|Annie M.G. Schmidt|Thea Beckman|Paul Biegel|Guus Kuijer
K|Wie schreef de Harry Potter-boeken?|J.K. Rowling|Roald Dahl|J.R.R. Tolkien|C.S. Lewis
K|Wie schreef 'Sjakie en de chocoladefabriek'?|Roald Dahl|Astrid Lindgren|Enid Blyton|Lewis Carroll
K|Welke Zweedse schrijfster bedacht Pippi Langkous?|Astrid Lindgren|Selma Lagerlöf|Tove Jansson|Annie M.G. Schmidt
K|Welke Deense schrijver schreef 'Het lelijke jonge eendje'?|Hans Christian Andersen|De gebroeders Grimm|Charles Perrault|Roald Dahl
K|Wie schreef 'Don Quichot'?|Miguel de Cervantes|Dante Alighieri|Victor Hugo|Homerus
K|Welk Grieks dichtwerk vertelt over de lange zwerftocht van Odysseus?|De Odyssee|De Ilias|De Aeneis|De Goddelijke Komedie
K|Welke Belgische schilder zette 'Ceci n'est pas une pipe' onder een pijp?|René Magritte|James Ensor|Paul Delvaux|Peter Paul Rubens
K|Welke barokschilder uit Antwerpen staat bekend om zijn weelderige figuren?|Peter Paul Rubens|Jan van Eyck|Pieter Bruegel de Oude|Jeroen Bosch
K|Welke schilder uit 's-Hertogenbosch maakte 'De tuin der lusten'?|Jeroen Bosch|Rembrandt van Rijn|Pieter Bruegel de Oude|Jan Steen
K|Wat is een sonnet?|Een gedicht van veertien regels|Een toneelstuk in vijf bedrijven|Een kort verhaal|Een lied voor koor
K|Hoe heet het beroemde Griekse beeld van een vrouw zonder armen in het Louvre?|Venus van Milo|Nike van Samothrake|David|De denker
K|Wie maakte het beeld 'De denker'?|Auguste Rodin|Michelangelo|Donatello|Henry Moore
K|In welke stad staat het originele beeld 'David' van Michelangelo?|Florence|Rome|Venetië|Milaan
R|Hoe heet de ster in het midden van ons zonnestelsel?|De zon|Sirius|De Poolster|Vega
R|Welke planeet staat het verst van de zon?|Neptunus|Uranus|Saturnus|Jupiter
R|Hoe heet het sterrenstelsel waarin wij wonen?|De Melkweg|Andromeda|De Grote Beer|Orion
R|Hoe lang doet de aarde over één rondje om de zon?|Ongeveer een jaar|Een dag|Een maand|Een week
R|Hoe lang doet de aarde over één keer draaien om haar eigen as?|Ongeveer een dag|Een jaar|Een maand|Een uur
R|Welke planeet is na Jupiter de grootste?|Saturnus|Neptunus|Aarde|Uranus
R|Welke planeet is de heetste van ons zonnestelsel?|Venus|Mercurius|Mars|Jupiter
R|Welk hemellichaam telt sinds 2006 niet meer als planeet?|Pluto|Ceres|Eris|Mercurius
R|Wie was de eerste vrouw in de ruimte?|Valentina Teresjkova|Sally Ride|Joeri Gagarin|Mae Jemison
R|Hoe heette de eerste kunstmaan, gelanceerd in 1957?|Spoetnik 1|Apollo 1|Explorer 1|Vostok 1
R|Met welke missie landden in 1969 voor het eerst mensen op de maan?|Apollo 11|Apollo 13|Gemini 4|Spoetnik 2
R|Wat meet je in lichtjaren?|Afstand|Tijd|Snelheid|Helderheid
R|Wat is een vallende ster eigenlijk?|Een meteoor die in de dampkring opbrandt|Een ster die uit elkaar valt|Een botsende komeet|Een satelliet
R|Welke Nederlandse astronaut verbleef in 2011 en 2012 een half jaar in het ISS?|André Kuipers|Wubbo Ockels|Frank De Winne|Lodewijk van den Berg
R|Op welke planeet woedt de grote rode vlek, een enorme storm?|Jupiter|Mars|Saturnus|Neptunus
R|Hoe heet het internationale ruimtestation dat om de aarde draait?|ISS|Mir|Skylab|Hubble
R|Welke ruimtetelescoop draait sinds 1990 om de aarde?|Hubble|James Webb|Kepler|Spitzer
R|Hoeveel manen heeft Mars?|Twee|Eén|Geen|Vier
R|Welke planeet draait als het ware op zijn kant om de zon?|Uranus|Neptunus|Venus|Saturnus
R|In welk sterrenbeeld staat de Poolster?|Kleine Beer|Grote Beer|Orion|Cassiopeia
R|Hoe heet het als de maan de zon voor ons bedekt?|Zonsverduistering|Maansverduistering|Supernova|Zonnewende
R|Welke planeet wordt ook wel de avondster genoemd?|Venus|Mars|Jupiter|Mercurius
R|Hoe heette het ruimtevaartuig waarmee Joeri Gagarin in 1961 de ruimte in ging?|Vostok 1|Apollo 1|Spoetnik 1|Sojoez 1
Z|Hoeveel tanden heeft een volwassene met verstandskiezen meestal?|32|28|30|36
Z|Hoeveel melktanden heeft een kind meestal?|20|24|16|28
Z|Welk orgaan pompt het bloed door het lichaam?|Het hart|De longen|De lever|De nieren
Z|Welke organen filteren het bloed en maken urine?|De nieren|De lever|De maag|De milt
Z|Waar zit het kleinste botje van je lichaam?|In het oor|In de teen|In de vinger|In de neus
Z|Wat is het langste bot van het menselijk lichaam?|Het dijbeen|Het scheenbeen|Het opperarmbeen|Het sleutelbeen
Z|Welke bloedgroep heet de universele donor?|O negatief|AB positief|A positief|B negatief
Z|Welke vitamine maakt je huid aan onder invloed van zonlicht?|Vitamine D|Vitamine C|Vitamine A|Vitamine B12
Z|Welke vitamine zit veel in sinaasappels?|Vitamine C|Vitamine D|Vitamine K|Vitamine E
Z|Hoe heet de stof in rode bloedcellen die zuurstof vervoert?|Hemoglobine|Melanine|Insuline|Keratine
Z|Welk hormoon verlaagt de hoeveelheid suiker in je bloed?|Insuline|Adrenaline|Melatonine|Cortisol
Z|Welke spier is de grootste van het menselijk lichaam?|De grote bilspier|De biceps|De hartspier|De kuitspier
Z|Hoeveel kamers heeft het menselijk hart?|Vier|Twee|Drie|Zes
Z|Welk orgaan maakt gal en is het grootste orgaan in je buik?|De lever|De maag|De milt|De alvleesklier
Z|Hoe heet het gekleurde deel van je oog?|Iris|Pupil|Netvlies|Hoornvlies
Z|Hoe heet het zwarte rondje midden in je oog?|Pupil|Iris|Lens|Netvlies
Z|Wat is de normale lichaamstemperatuur van een mens ongeveer?|37 °C|35 °C|39 °C|40 °C
Z|Hoe heten de bloedvaten die bloed van het hart af voeren?|Slagaders|Aders|Lymfevaten|Zenuwen
Z|Hoeveel liter bloed heeft een volwassene ongeveer?|5 liter|2 liter|10 liter|1 liter
Z|Waar maakt je lichaam rode bloedcellen aan?|In het beenmerg|In het hart|In de longen|In de maag
Z|Waar zit de achillespees?|Boven de hiel|In de knie|In de schouder|In de pols
Z|Wat beschermt de schedel?|De hersenen|Het hart|De longen|De maag
Z|Hoeveel ribben heeft een mens meestal?|24|20|12|32
Z|Wat doet een vaccin?|Het leert je afweer een ziekteverwekker herkennen|Het doodt alle bacteriën|Het verlaagt koorts|Het vervangt bloed
V|Welke broers maakten in 1903 de eerste gemotoriseerde vlucht?|De gebroeders Wright|De gebroeders Grimm|De gebroeders Lumière|De gebroeders Montgolfier
V|Wie wordt meestal gezien als de uitvinder van de telefoon?|Alexander Graham Bell|Thomas Edison|Guglielmo Marconi|Samuel Morse
V|Welke Nederlandse wetenschapper vond de slingerklok uit?|Christiaan Huygens|Antoni van Leeuwenhoek|Simon Stevin|Cornelis Drebbel
V|Welke Schotse uitvinder verbeterde de stoommachine en gaf zijn naam aan de eenheid van vermogen?|James Watt|Isaac Newton|George Stephenson|Michael Faraday
V|Waar staat de afkorting 'www' voor?|World Wide Web|Wide World Web|Web World Wide|World Web Wide
V|Welke Brit bedacht het World Wide Web?|Tim Berners-Lee|Bill Gates|Steve Jobs|Alan Turing
V|Wat is de eenheid van elektrische spanning?|Volt|Watt|Ohm|Newton
V|Wat is de eenheid van kracht?|Newton|Joule|Pascal|Watt
V|Welk apparaat zet geluid om in een elektrisch signaal?|Microfoon|Luidspreker|Versterker|Batterij
V|Welk Nederlands bedrijf bracht in 1963 de compactcassette op de markt?|Philips|Sony|Grundig|Panasonic
V|Welke twee bedrijven ontwikkelden samen de cd?|Philips en Sony|Apple en IBM|Samsung en LG|Nokia en Ericsson
V|Hoeveel bits zitten er in een byte?|Acht|Vier|Tien|Zestien
V|Met welke cijfers rekent een computer intern?|Nullen en enen|De cijfers 0 tot en met 9|Romeinse cijfers|Alleen even getallen
V|Waar staat de afkorting 'gps' voor?|Global Positioning System|General Position Service|Global Path Sensor|Geo Pointing System
V|Wat zet een windturbine om in elektriciteit?|De beweging van de wind|Zonlicht|Warmte uit de grond|Getijden
V|Welk metaal wordt veel in elektriciteitskabels gebruikt omdat het stroom goed geleidt?|Koper|Lood|IJzer|Zink
V|Welke stormvloedkering in Zeeland hoort bij de Deltawerken?|Oosterscheldekering|Afsluitdijk|Houtribdijk|Hoover Dam
V|Hoe heet de beweegbare stormvloedkering bij Hoek van Holland?|Maeslantkering|Oosterscheldekering|Haringvlietdam|Afsluitdijk
V|In welk jaar kwam de eerste iPhone uit?|2007|2004|2010|2001
V|Wie schreef in de 19e eeuw al een programma voor de rekenmachine van Charles Babbage?|Ada Lovelace|Grace Hopper|Marie Curie|Alan Turing
V|Hoe heet het schrift van voelbare puntjes waarmee blinde mensen lezen?|Braille|Morse|Semafoor|Gebarentaal
V|Welke code gebruikt korte en lange signalen, zoals drie kort, drie lang, drie kort voor SOS?|Morsecode|Braille|Binaire code|Streepjescode
D|Welk zoogdier legt eieren?|Vogelbekdier|Dolfijn|Vleermuis|Kangoeroe
D|Hoe heet een jonge hond?|Pup|Welp|Kalf|Veulen
D|Hoe heet een jonge leeuw?|Welp|Pup|Kalf|Veulen
D|Welk dier kan van kleur veranderen om op te gaan in zijn omgeving?|Kameleon|Leguaan|Krokodil|Schildpad
D|Hoeveel poten heeft een vlinder?|Zes|Vier|Acht|Tien
D|Wat eet een koala vooral?|Eucalyptusbladeren|Bamboe|Gras|Insecten
D|Wat is het grootste landdier?|Afrikaanse olifant|Neushoorn|Nijlpaard|Giraffe
D|Wat is het hoogste dier ter wereld?|Giraffe|Olifant|Struisvogel|Eland
D|Welke vogel kan niet vliegen en broedt op Antarctica?|Keizerspinguïn|Albatros|Stormvogel|Jan-van-gent
D|Hoe noem je dieren die alleen planten eten?|Herbivoren|Carnivoren|Omnivoren|Insectivoren
D|Hoe noem je een dier dat zowel planten als vlees eet?|Alleseter|Planteneter|Vleeseter|Aaseter
D|Welke slang is de langste ter wereld?|Netpython|Anaconda|Cobra|Boa constrictor
D|In welk lichaamsdeel groeit een jonge kangoeroe op?|In de buidel|In een nest|In een hol|Op de rug
D|Hoeveel armen heeft een octopus?|Acht|Zes|Tien|Twaalf
D|Welk dier wordt het schip van de woestijn genoemd?|Kameel|Paard|Ezel|Olifant
D|Waarmee ademt een vis?|Met kieuwen|Met longen|Met een blaasgat|Met de vinnen
D|Welk dier houdt een winterslaap?|Egel|Vos|Konijn|Hert
D|Hoe heet het geluid dat een ezel maakt?|Balken|Hinniken|Loeien|Blaten
D|Hoe heet het geluid dat een paard maakt?|Hinniken|Balken|Loeien|Mekkeren
D|Hoe heet een groep vissen die samen zwemt?|School|Kudde|Roedel|Zwerm
D|Wat is het grootste katachtige roofdier?|Tijger|Leeuw|Jaguar|Luipaard
D|Hoeveel bulten heeft een dromedaris?|Eén|Twee|Drie|Geen
D|Waar leeft de ijsbeer in het wild?|Rond de Noordpool|Op Antarctica|In de Himalaya|In de Sahara
D|Hoe heet het stadium tussen rups en vlinder?|Pop|Larve|Ei|Nimf
D|Welk dier kan zijn staart loslaten om te ontsnappen?|Hagedis|Slang|Kikker|Schildpad
D|Hoe heet een mannetjeseend?|Woerd|Gander|Haan|Ram
D|Hoe heet een vrouwtjesvarken?|Zeug|Ooi|Merrie|Hinde`;
  let QS = null;
  const questions = () => QS || (QS = RAW.trim().split('\n').map((l) => { const [c, q, ...a] = l.split('|'); return { c, q, a }; }));
  const SECS = 15, PER_ROUND = 10, PER_PLAYER = 5, RACE = 60;
  const variant = (ctx, k, d, ok) => {
    const lk = ctx.session && ctx.session.options;
    if (lk && k in lk) return ctx.option(k, d);
    if (ctx.mode !== 'solo') return d;
    const v = ctx.setting(k, d);
    return v === d || (ok && !ok.includes(v)) ? d : ctx.option(k, d);
  };
  const variantSeg = (ctx, k, opts, d) => ctx.mode !== 'solo' ? null : ctx.choice(opts, (opts.find((o) => o[0] === ctx.setting(k, d)) || [d])[0], (nv) => { ctx.setSetting(k, nv); ctx.clearSave(); ctx.restart(); }, k);

  // Levels: eerst een rondje langs alles, dan themawerelden, en tot slot meer vragen, minder tijd en minder fouten.
  const WORLDS = [['Opwarmen', 1], ['Wereldburger', 13], ['Natuurkenner', 25], ['Vrije tijd', 37], ['Quizkampioen', 49]];
  const LV_CATS = ['L', 'A', 'N', 'S', 'M', 'F', 'W', 'T', 'E', 'B', 'D', 'K'];
  function levelCfg(n) {
    const w = Math.floor((n - 1) / 12), k = (n - 1) % 12;
    let cat, q, need, secs;
    if (w === 0) { cat = LV_CATS[k]; q = 6; need = k < 6 ? 4 : 5; secs = 15; }
    else if (w === 1) { cat = ['A', 'G', 'B', 'K'][k % 4]; q = 8; need = k < 6 ? 5 : 6; secs = k < 6 ? 15 : 12; }
    else if (w === 2) { cat = ['N', 'D', 'R', 'Z', 'W', 'V'][k % 6]; q = 8; need = 6; secs = 12; }
    else if (w === 3) { cat = ['S', 'M', 'F', 'E', 'T', 'L'][k % 6]; q = 10; need = k < 6 ? 7 : 8; secs = k < 6 ? 12 : 10; }
    else { cat = 'mix'; q = 10; need = k < 4 ? 8 : 9; secs = k < 6 ? 10 : 8; }
    const name = cat === 'mix' ? 'gemengde vragen' : CATS[cat];
    return {
      options: { cat, n: q, need, secs },
      goal: need + ' van de ' + q + ' goed · ' + name + ' · ' + secs + ' s per vraag',
      pass: (r) => !!r.data && r.data.right >= need,
      stars: (r) => (r.data.right >= q ? 3 : r.data.right >= need + Math.ceil((q - need) / 2) ? 2 : 1),
    };
  }

  // Kaartkleur en plaatje per categorie (viewBox 24, lijnen in currentColor).
  const CAT_COL = { A: '#3A78C9', G: '#A8743F', N: '#4E9F5E', S: '#D6453D', M: '#7B5CC8', F: '#E0679A', W: '#2E9C9A', T: '#22324F', E: '#EE8E33', B: '#C99A1E', L: '#55607A', K: '#B5466B', R: '#3B3F8F', Z: '#B8562E', V: '#5C6B7A', D: '#6E8E3A' };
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
    K: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 2-1 1.6-2-.5-1.2.3-2.5 1.7-2.5H17a3.5 3.5 0 0 0 3.5-3.5c0-5-3.8-9-8.5-9z"/><circle cx="8" cy="11" r="1.2"/><circle cx="11.5" cy="7.5" r="1.2"/><circle cx="16" cy="9" r="1.2"/>',
    R: '<path d="M12 3c3 2.5 4.5 6 4 11H8c-.5-5 1-8.5 4-11z"/><circle cx="12" cy="9.5" r="1.6"/><path d="M8 14l-2.5 3 .5 2.5 3-2M16 14l2.5 3-.5 2.5-3-2M10.5 17.5l1.5 3.5 1.5-3.5"/>',
    Z: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/><path d="M6 12.5h3l1.5-2.5 2 4.5 1.5-2h4"/>',
    V: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5V6M12 18v2.5M3.5 12H6M18 12h2.5M6 6l1.8 1.8M16.2 16.2L18 18M6 18l1.8-1.8M16.2 7.8L18 6"/>',
    D: '<circle cx="7" cy="10" r="1.8"/><circle cx="10.5" cy="6.5" r="1.8"/><circle cx="14.5" cy="6.5" r="1.8"/><circle cx="18" cy="10" r="1.8"/><path d="M12 11.5c-3 0-5.5 3.5-5.5 6 0 1.5 1.2 2.5 2.7 2.2 1-.2 1.8-.7 2.8-.7s1.8.5 2.8.7c1.5.3 2.7-.7 2.7-2.2 0-2.5-2.5-6-5.5-6z"/>',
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
      <li>Samen spelen: om de beurt een vraag, met een tussenscherm wie er aan de beurt is.</li></ul>
      <h3>Varianten</h3><ul>
      <li><b>Sudden death</b>: vragen tot je eerste fout. Hoe ver kom je?</li>
      <li><b>Tijdrace</b>: 60 seconden in totaal. Beantwoord zoveel mogelijk vragen goed.</li></ul>
      <p>Bijna 600 vragen in 16 categorieën, van aardrijkskunde en sport tot ruimte, dieren en kunst.</p>
      <h3>Levels</h3><p>Zestig levels per categorie en gemengd: haal genoeg goede antwoorden. Alles goed geeft drie sterren.</p>`,
    css,
    levels: { count: 60, get: levelCfg, worlds: WORLDS },
    achievements: [
      { id: 'perfect', name: 'Alleskenner', desc: 'Beantwoord alle tien vragen van een gewone ronde goed.', icon: 'crown', test: (e) => e.mode !== 'level' && e.data && e.data.mode === 'std' && e.data.right === 10 && e.data.total === 10 },
      { id: 'sudden', name: 'Onverslaanbaar', desc: 'Beantwoord 20 vragen op rij goed in sudden death.', icon: 'flame', test: (e) => e.data && e.data.mode === 'sudden' && e.data.right >= 20 },
      { id: 'race', name: 'Sneltrein', desc: 'Beantwoord 15 vragen goed in een tijdrace.', icon: 'clock', test: (e) => e.data && e.data.mode === 'race' && e.data.right >= 15 },
      { id: 'reeks', name: 'Reeksenkoning', desc: 'Haal een reeks van 10 goede antwoorden.', icon: 'starFill', test: (e) => e.data && e.data.streak >= 10 },
      { id: 'flits', name: 'Bliksemsnel', desc: 'Beantwoord een vraag goed binnen 2 seconden.', icon: 'bolt', test: (e) => e.data && e.data.fastest != null && e.data.fastest <= 2 },
      { id: 'cats', name: 'Veelweter', desc: 'Geef goede antwoorden in alle 16 categorieën.', icon: 'globe', test: () => App.records('quiz').get('stat:cats', []).length >= 16 },
      { id: 'kluis', name: 'Kenniskluis', desc: 'Geef in totaal 500 goede antwoorden.', icon: 'medal', test: () => App.records('quiz').get('stat:right', 0) >= 500 },
    ],
    mount(root, ctx) {
      const { h } = ctx;
      const local = ctx.mode === 'local' && ctx.players && ctx.players.length >= 2;
      const players = local ? ctx.players : [null];
      const isLevel = ctx.mode === 'level';
      const mode = local || isLevel ? 'std' : variant(ctx, 'mode', 'std', ['std', 'sudden', 'race']);
      const endless = mode !== 'std';
      const cat = isLevel ? ctx.option('cat', 'mix') : 'mix';
      const QSECS = isLevel ? ctx.option('secs', SECS) : SECS;
      const need = isLevel ? ctx.option('need', 0) : 0;
      const src = questions().filter((q) => cat === 'mix' || q.c === cat);
      const total = local ? players.length * PER_PLAYER : isLevel ? Math.min(src.length, ctx.option('n', PER_ROUND)) : endless ? src.length : PER_ROUND;
      // vragen kiezen: willekeurig, niet twee keer dezelfde categorie achter elkaar
      const pool = ctx.shuffle(src.slice());
      const set = [];
      while (set.length < total && pool.length) {
        const last = set.length ? set[set.length - 1].c : null;
        let k = pool.findIndex((q) => q.c !== last);
        if (k < 0) k = 0;
        set.push(pool.splice(k, 1)[0]);
      }
      const score = players.map(() => 0), streak = players.map(() => 0), right = players.map(() => 0);
      let qi = 0, bestStreak = 0, fastest = null, raceOver = false;
      const catsRight = new Set();
      const label = () => (endless ? String(qi + 1) : qi + 1 + ' / ' + total);
      const box = h('div', { style: { display: 'contents' } });
      root.append(box);
      let bar = null;
      if (!local) {
        bar = ctx.bar([{ key: 'q', label: 'Vraag', value: label() }, { key: 'p', label: 'Punten', value: 0, hl: true }, mode === 'race' ? { key: 't', label: 'Tijd', value: RACE + 's' } : { key: 's', label: 'Reeks', value: 0 }]);
        root.insertBefore(bar, box);
        const modeSeg = variantSeg(ctx, 'mode', [['std', 'Tien vragen'], ['sudden', 'Sudden death'], ['race', 'Tijdrace']], 'std');
        if (modeSeg) root.insertBefore(h('div', { class: 'g-row' }, modeSeg), bar);
      }
      const raceTimer = mode === 'race' ? ctx.timer((sec) => {
        const left = Math.max(0, RACE - sec);
        bar.set('t', left + 's');
        if (left <= 0 && !raceOver) { raceOver = true; raceTimer.stop(); token++; ctx.timeout(end, 300); }
      }) : null;
      let keyFn = null, token = 0;
      ctx.keys((e) => { if (keyFn) keyFn(e); });

      next();

      function next() {
        if (raceOver) return;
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
            h('div', { class: 'qz-head' }, h('span', { class: 'qz-badge' }, ctx.svg(CAT_ICON[q.c] || CAT_ICON.L)), h('span', { class: 'qz-cat' }, CATS[q.c]), h('span', { class: 'qz-num' }, label())),
            h('div', { class: 'qz-body' }, mode === 'race' ? null : timeEl, h('div', { class: 'qz-q' }, q.q))),
          optsEl, fb);
        box.replaceChildren(card);
        if (bar) bar.set('q', label());
        if (raceTimer && !raceTimer.running) raceTimer.start();
        keyFn = (e) => { if (/^[1-4]$/.test(e.key)) answer(+e.key - 1); };
        const tick = ctx.interval(() => {
          if (my !== token) { clearInterval(tick); return; }
          if (answered || mode === 'race') return;
          const left = Math.max(0, QSECS - (performance.now() - started) / 1000);
          timeEl.firstChild.style.transform = `scaleX(${left / QSECS})`;
          timeEl.classList.toggle('low', left <= 4);
          if (left <= 0) answer(-1);
        }, 50);
        function answer(i) {
          if (answered || my !== token) return;
          answered = true; clearInterval(tick);
          const used = (performance.now() - started) / 1000;
          const left = Math.max(0, QSECS - used);
          const good = i >= 0 && opts[i].ok;
          optsEl.classList.add('locked');
          opts.forEach((o, k) => { if (o.ok) o.el.classList.add('ok'); else if (k === i) o.el.classList.add('bad'); else o.el.classList.add('dim'); });
          let gain = 0;
          if (good) {
            streak[pi]++; right[pi]++; bestStreak = Math.max(bestStreak, streak[pi]);
            if (!local) { catsRight.add(q.c); fastest = fastest == null ? used : Math.min(fastest, used); }
            const speed = mode === 'race' ? 0 : Math.round((left / QSECS) * 100), bonus = streak[pi] >= 2 ? Math.min(100, (streak[pi] - 1) * 25) : 0;
            gain = 100 + speed + bonus; score[pi] += gain;
            ctx.sfx.good(); ctx.vibrate(10);
            fb.replaceChildren(h('span', null, h('b', { class: 'ok' }, 'Goed! '), 'Snelheid +' + speed + (bonus ? ' · reeks +' + bonus : '')), h('span', { class: 'gain' }, '+' + gain));
          } else {
            streak[pi] = 0; ctx.sfx.bad(); ctx.vibrate(25);
            fb.replaceChildren(h('span', null, h('b', { class: 'bad' }, i < 0 ? 'Tijd is om. ' : 'Helaas. '), 'Het antwoord is ', h('b', null, q.a[0]), '.'));
          }
          if (bar) { bar.set('p', score[0]); bar.set('s', streak[0]); }
          const stop = mode === 'sudden' && !good;
          const nextBtn = h('button', { class: 'btn sm primary', onclick: go }, qi + 1 >= set.length || stop ? 'Uitslag' : 'Volgende', ctx.icon('arrowR'));
          fb.appendChild(nextBtn);
          let moved = false;
          function go() { if (moved || my !== token) return; moved = true; if (stop) return end(); qi++; next(); }
          keyFn = (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); go(); } };
          ctx.timeout(go, mode === 'race' ? (good ? 600 : 1300) : good ? 1800 : 2800);
        }
      }
      let ended = false;
      function end() {
        if (ended) return;
        ended = true;
        keyFn = null;
        if (!local) {
          if (raceTimer) raceTimer.stop();
          token++;
          const r0 = right[0], asked = endless ? Math.min(set.length, qi + 1) : total;
          const bk = mode === 'std' ? 'pts' : 'pts:' + mode;
          const pts = score[0], nb = !isLevel && ctx.best(bk) != null & ctx.setBest(bk, pts, 'max');
          ctx.setStat('right', ctx.stat('right', 0) + r0);
          const cs = ctx.stat('cats', []), add = [...catsRight].filter((c) => !cs.includes(c));
          if (add.length) ctx.setStat('cats', cs.concat(add));
          const data = { mode, right: r0, total: asked, streak: bestStreak, fastest };
          const win = isLevel ? r0 >= need : endless ? r0 >= 10 : r0 >= total / 2;
          const title = endless ? (mode === 'sudden' ? r0 + ' op rij goed' : r0 + ' goed in een minuut') : r0 === total ? 'Alles goed!' : isLevel ? (win ? 'Level gehaald' : 'Net niet') : r0 >= 7 ? 'Sterk gespeeld' : r0 >= 5 ? 'Goed gedaan' : 'Volgende keer beter';
          const text = mode === 'sudden' ? 'Je eerste fout kwam bij vraag ' + asked + '.' : mode === 'race' ? r0 + ' van de ' + asked + ' vragen goed in ' + RACE + ' seconden.' : r0 + ' van de ' + total + ' vragen goed.' + (isLevel ? ' Nodig: ' + need + '.' : '');
          ctx.finish({ win, score: pts, data, title, text, stats: [['Punten', pts, nb], ['Goed', r0 + ' / ' + asked], ['Langste reeks', bestStreak]] });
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
