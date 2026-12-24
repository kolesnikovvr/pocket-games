// key|zone|country|English|Russian|Vietnamese (if different)|other names, and ~regions
// Keys are part of shared links: never rename or reuse one. Old zone names are used where old browsers need them.
const RAW = `
kiritimati|Pacific/Kiritimati|KI|Kiritimati|Киритимати||christmas island
tarawa|Pacific/Tarawa|KI|Tarawa|Тарава
apia|Pacific/Apia|WS|Apia|Апиа
nukualofa|Pacific/Tongatapu|TO|Nukuʻalofa|Нукуалофа||nukualofa
chatham|Pacific/Chatham|NZ|Chatham Islands|Острова Чатем|Quần đảo Chatham
auckland|Pacific/Auckland|NZ|Auckland|Окленд (Н. Зеландия)
wellington|Pacific/Auckland|NZ|Wellington|Веллингтон
christchurch|Pacific/Auckland|NZ|Christchurch|Крайстчерч
suva|Pacific/Fiji|FJ|Suva|Сува
petropavlovsk|Asia/Kamchatka|RU|Petropavlovsk-Kamchatsky|Петропавловск-Камчатский
norfolk|Pacific/Norfolk|NF|Norfolk Island|Остров Норфолк|Đảo Norfolk
magadan|Asia/Magadan|RU|Magadan|Магадан
sakhalin|Asia/Sakhalin|RU|Yuzhno-Sakhalinsk|Южно-Сахалинск
noumea|Pacific/Noumea|NC|Nouméa|Нумеа
honiara|Pacific/Guadalcanal|SB|Honiara|Хониара
sydney|Australia/Sydney|AU|Sydney|Сидней||~new south wales
melbourne|Australia/Melbourne|AU|Melbourne|Мельбурн||~victoria
canberra|Australia/Sydney|AU|Canberra|Канберра
hobart|Australia/Hobart|AU|Hobart|Хобарт||~tasmania,~тасмания
brisbane|Australia/Brisbane|AU|Brisbane|Брисбен||~queensland
adelaide|Australia/Adelaide|AU|Adelaide|Аделаида
darwin|Australia/Darwin|AU|Darwin|Дарвин
eucla|Australia/Eucla|AU|Eucla|Юкла
perth|Australia/Perth|AU|Perth|Перт||~western australia
lordhowe|Australia/Lord_Howe|AU|Lord Howe Island|Остров Лорд-Хау|Đảo Lord Howe
vladivostok|Asia/Vladivostok|RU|Vladivostok|Владивосток
khabarovsk|Asia/Vladivostok|RU|Khabarovsk|Хабаровск
guam|Pacific/Guam|GU|Guam|Гуам
portmoresby|Pacific/Port_Moresby|PG|Port Moresby|Порт-Морсби
tokyo|Asia/Tokyo|JP|Tokyo|Токио
osaka|Asia/Tokyo|JP|Osaka|Осака
sapporo|Asia/Tokyo|JP|Sapporo|Саппоро
seoul|Asia/Seoul|KR|Seoul|Сеул
busan|Asia/Seoul|KR|Busan|Пусан
pyongyang|Asia/Pyongyang|KP|Pyongyang|Пхеньян|Bình Nhưỡng
yakutsk|Asia/Yakutsk|RU|Yakutsk|Якутск
chita|Asia/Chita|RU|Chita|Чита
beijing|Asia/Shanghai|CN|Beijing|Пекин|Bắc Kinh|peking
shanghai|Asia/Shanghai|CN|Shanghai|Шанхай|Thượng Hải
shenzhen|Asia/Shanghai|CN|Shenzhen|Шэньчжэнь|Thâm Quyến
guangzhou|Asia/Shanghai|CN|Guangzhou|Гуанчжоу|Quảng Châu|canton
chengdu|Asia/Shanghai|CN|Chengdu|Чэнду|Thành Đô
hongkong|Asia/Hong_Kong|HK|Hong Kong|Гонконг|Hồng Kông|hk
taipei|Asia/Taipei|TW|Taipei|Тайбэй|Đài Bắc
manila|Asia/Manila|PH|Manila|Манила
cebu|Asia/Manila|PH|Cebu|Себу
singapore|Asia/Singapore|SG|Singapore|Сингапур
kualalumpur|Asia/Kuala_Lumpur|MY|Kuala Lumpur|Куала-Лумпур||kl
bali|Asia/Makassar|ID|Bali|Бали||denpasar,ubud
irkutsk|Asia/Irkutsk|RU|Irkutsk|Иркутск
ulanude|Asia/Irkutsk|RU|Ulan-Ude|Улан-Удэ
ulaanbaatar|Asia/Ulaanbaatar|MN|Ulaanbaatar|Улан-Батор||ulan bator
hanoi|Asia/Saigon|VN|Hanoi|Ханой|Hà Nội|ha noi
hcmc|Asia/Saigon|VN|Ho Chi Minh City|Хошимин|TP. Hồ Chí Minh|saigon,sai gon,hcmc,сайгон,hochiminh,sg
danang|Asia/Saigon|VN|Da Nang|Дананг|Đà Nẵng|danang
hue|Asia/Saigon|VN|Hue|Хюэ|Huế
haiphong|Asia/Saigon|VN|Hai Phong|Хайфон|Hải Phòng|haiphong
cantho|Asia/Saigon|VN|Can Tho|Кантхо|Cần Thơ
nhatrang|Asia/Saigon|VN|Nha Trang|Нячанг|Nha Trang
dalat|Asia/Saigon|VN|Da Lat|Далат|Đà Lạt|dalat
vinh|Asia/Saigon|VN|Vinh|Винь|Vinh
phuquoc|Asia/Saigon|VN|Phu Quoc|Фукуок|Phú Quốc
bangkok|Asia/Bangkok|TH|Bangkok|Бангкок
phuket|Asia/Bangkok|TH|Phuket|Пхукет
phnompenh|Asia/Phnom_Penh|KH|Phnom Penh|Пномпень|Phnôm Pênh
vientiane|Asia/Vientiane|LA|Vientiane|Вьентьян|Viêng Chăn
jakarta|Asia/Jakarta|ID|Jakarta|Джакарта
jayapura|Asia/Jayapura|ID|Jayapura|Джаяпура
krasnoyarsk|Asia/Krasnoyarsk|RU|Krasnoyarsk|Красноярск
novosibirsk|Asia/Novosibirsk|RU|Novosibirsk|Новосибирск
tomsk|Asia/Tomsk|RU|Tomsk|Томск
kemerovo|Asia/Novokuznetsk|RU|Kemerovo|Кемерово
barnaul|Asia/Barnaul|RU|Barnaul|Барнаул
yangon|Asia/Rangoon|MM|Yangon|Янгон||rangoon
omsk|Asia/Omsk|RU|Omsk|Омск
dhaka|Asia/Dhaka|BD|Dhaka|Дакка
bishkek|Asia/Bishkek|KG|Bishkek|Бишкек
thimphu|Asia/Thimphu|BT|Thimphu|Тхимпху
kathmandu|Asia/Katmandu|NP|Kathmandu|Катманду
delhi|Asia/Calcutta|IN|New Delhi|Дели||delhi,нью дели
mumbai|Asia/Calcutta|IN|Mumbai|Мумбаи||bombay
bengaluru|Asia/Calcutta|IN|Bengaluru|Бангалор||bangalore
chennai|Asia/Calcutta|IN|Chennai|Ченнаи||madras
kolkata|Asia/Calcutta|IN|Kolkata|Калькутта||calcutta
hyderabad|Asia/Calcutta|IN|Hyderabad|Хайдарабад
goa|Asia/Calcutta|IN|Goa|Гоа
colombo|Asia/Colombo|LK|Colombo|Коломбо
almaty|Asia/Almaty|KZ|Almaty|Алматы||алма ата,alma ata
astana|Asia/Almaty|KZ|Astana|Астана
tashkent|Asia/Tashkent|UZ|Tashkent|Ташкент
samarkand|Asia/Samarkand|UZ|Samarkand|Самарканд
dushanbe|Asia/Dushanbe|TJ|Dushanbe|Душанбе
ashgabat|Asia/Ashgabat|TM|Ashgabat|Ашхабад
karachi|Asia/Karachi|PK|Karachi|Карачи
islamabad|Asia/Karachi|PK|Islamabad|Исламабад
lahore|Asia/Karachi|PK|Lahore|Лахор
male|Indian/Maldives|MV|Malé|Мале
yekaterinburg|Asia/Yekaterinburg|RU|Yekaterinburg|Екатеринбург
chelyabinsk|Asia/Yekaterinburg|RU|Chelyabinsk|Челябинск
ufa|Asia/Yekaterinburg|RU|Ufa|Уфа
perm|Asia/Yekaterinburg|RU|Perm|Пермь
tyumen|Asia/Yekaterinburg|RU|Tyumen|Тюмень
kabul|Asia/Kabul|AF|Kabul|Кабул
dubai|Asia/Dubai|AE|Dubai|Дубай
abudhabi|Asia/Dubai|AE|Abu Dhabi|Абу-Даби
muscat|Asia/Muscat|OM|Muscat|Маскат
tbilisi|Asia/Tbilisi|GE|Tbilisi|Тбилиси
batumi|Asia/Tbilisi|GE|Batumi|Батуми
yerevan|Asia/Yerevan|AM|Yerevan|Ереван
baku|Asia/Baku|AZ|Baku|Баку
samara|Europe/Samara|RU|Samara|Самара
izhevsk|Europe/Samara|RU|Izhevsk|Ижевск
saratov|Europe/Saratov|RU|Saratov|Саратов
portlouis|Indian/Mauritius|MU|Port Louis|Порт-Луи
reunion|Indian/Reunion|RE|Réunion|Реюньон
tehran|Asia/Tehran|IR|Tehran|Тегеран
moscow|Europe/Moscow|RU|Moscow|Москва|Mát-xcơ-va|мск
petersburg|Europe/Moscow|RU|Saint Petersburg|Санкт-Петербург||питер,спб,petersburg,st petersburg,spb,leningrad
kazan|Europe/Moscow|RU|Kazan|Казань
nizhny|Europe/Moscow|RU|Nizhny Novgorod|Нижний Новгород||нижний
sochi|Europe/Moscow|RU|Sochi|Сочи
krasnodar|Europe/Moscow|RU|Krasnodar|Краснодар
rostov|Europe/Moscow|RU|Rostov-on-Don|Ростов-на-Дону
voronezh|Europe/Moscow|RU|Voronezh|Воронеж
volgograd|Europe/Volgograd|RU|Volgograd|Волгоград
kaliningrad|Europe/Kaliningrad|RU|Kaliningrad|Калининград
minsk|Europe/Minsk|BY|Minsk|Минск
istanbul|Europe/Istanbul|TR|Istanbul|Стамбул
antalya|Europe/Istanbul|TR|Antalya|Анталья
riyadh|Asia/Riyadh|SA|Riyadh|Эр-Рияд
doha|Asia/Qatar|QA|Doha|Доха
kuwait|Asia/Kuwait|KW|Kuwait City|Эль-Кувейт||kuwait
baghdad|Asia/Baghdad|IQ|Baghdad|Багдад
amman|Asia/Amman|JO|Amman|Амман
damascus|Asia/Damascus|SY|Damascus|Дамаск
nairobi|Africa/Nairobi|KE|Nairobi|Найроби
addisababa|Africa/Addis_Ababa|ET|Addis Ababa|Аддис-Абеба
kampala|Africa/Kampala|UG|Kampala|Кампала
daressalaam|Africa/Dar_es_Salaam|TZ|Dar es Salaam|Дар-эс-Салам
kyiv|Europe/Kiev|UA|Kyiv|Киев||kiev,київ
odesa|Europe/Kiev|UA|Odesa|Одесса||odessa,одеса
kharkiv|Europe/Kiev|UA|Kharkiv|Харьков||kharkov,харків
lviv|Europe/Kiev|UA|Lviv|Львов||lvov,львів
chisinau|Europe/Chisinau|MD|Chișinău|Кишинёв
bucharest|Europe/Bucharest|RO|Bucharest|Бухарест
sofia|Europe/Sofia|BG|Sofia|София
athens|Europe/Athens|GR|Athens|Афины
nicosia|Asia/Nicosia|CY|Nicosia|Никосия
limassol|Asia/Nicosia|CY|Limassol|Лимасол
helsinki|Europe/Helsinki|FI|Helsinki|Хельсинки
tallinn|Europe/Tallinn|EE|Tallinn|Таллин
riga|Europe/Riga|LV|Riga|Рига
vilnius|Europe/Vilnius|LT|Vilnius|Вильнюс
jerusalem|Asia/Jerusalem|IL|Jerusalem|Иерусалим
telaviv|Asia/Jerusalem|IL|Tel Aviv|Тель-Авив||tel aviv yafo
haifa|Asia/Jerusalem|IL|Haifa|Хайфа
beirut|Asia/Beirut|LB|Beirut|Бейрут
cairo|Africa/Cairo|EG|Cairo|Каир
johannesburg|Africa/Johannesburg|ZA|Johannesburg|Йоханнесбург
capetown|Africa/Johannesburg|ZA|Cape Town|Кейптаун
harare|Africa/Harare|ZW|Harare|Хараре
berlin|Europe/Berlin|DE|Berlin|Берлин
munich|Europe/Berlin|DE|Munich|Мюнхен||munchen
hamburg|Europe/Berlin|DE|Hamburg|Гамбург
frankfurt|Europe/Berlin|DE|Frankfurt|Франкфурт
cologne|Europe/Berlin|DE|Cologne|Кёльн||koln
paris|Europe/Paris|FR|Paris|Париж
lyon|Europe/Paris|FR|Lyon|Лион
marseille|Europe/Paris|FR|Marseille|Марсель
madrid|Europe/Madrid|ES|Madrid|Мадрид
barcelona|Europe/Madrid|ES|Barcelona|Барселона
valencia|Europe/Madrid|ES|Valencia|Валенсия
rome|Europe/Rome|IT|Rome|Рим
milan|Europe/Rome|IT|Milan|Милан
amsterdam|Europe/Amsterdam|NL|Amsterdam|Амстердам
brussels|Europe/Brussels|BE|Brussels|Брюссель
zurich|Europe/Zurich|CH|Zurich|Цюрих
geneva|Europe/Zurich|CH|Geneva|Женева
vienna|Europe/Vienna|AT|Vienna|Вена
prague|Europe/Prague|CZ|Prague|Прага
warsaw|Europe/Warsaw|PL|Warsaw|Варшава
krakow|Europe/Warsaw|PL|Kraków|Краков
wroclaw|Europe/Warsaw|PL|Wrocław|Вроцлав||wroclaw
budapest|Europe/Budapest|HU|Budapest|Будапешт
belgrade|Europe/Belgrade|RS|Belgrade|Белград
novisad|Europe/Belgrade|RS|Novi Sad|Нови-Сад
podgorica|Europe/Podgorica|ME|Podgorica|Подгорица
zagreb|Europe/Zagreb|HR|Zagreb|Загреб
ljubljana|Europe/Ljubljana|SI|Ljubljana|Любляна
sarajevo|Europe/Sarajevo|BA|Sarajevo|Сараево
tirana|Europe/Tirane|AL|Tirana|Тирана
stockholm|Europe/Stockholm|SE|Stockholm|Стокгольм
oslo|Europe/Oslo|NO|Oslo|Осло
copenhagen|Europe/Copenhagen|DK|Copenhagen|Копенгаген
lagos|Africa/Lagos|NG|Lagos|Лагос
algiers|Africa/Algiers|DZ|Algiers|Алжир
tunis|Africa/Tunis|TN|Tunis|Тунис
kinshasa|Africa/Kinshasa|CD|Kinshasa|Киншаса
casablanca|Africa/Casablanca|MA|Casablanca|Касабланка
marrakesh|Africa/Casablanca|MA|Marrakesh|Марракеш||marrakech
rabat|Africa/Casablanca|MA|Rabat|Рабат
london|Europe/London|GB|London|Лондон|Luân Đôn
manchester|Europe/London|GB|Manchester|Манчестер
edinburgh|Europe/London|GB|Edinburgh|Эдинбург||~scotland,~шотландия
cardiff|Europe/London|GB|Cardiff|Кардифф||~wales,~уэльс
belfast|Europe/London|GB|Belfast|Белфаст||~northern ireland,~северная ирландия
dublin|Europe/Dublin|IE|Dublin|Дублин
lisbon|Europe/Lisbon|PT|Lisbon|Лиссабон
porto|Europe/Lisbon|PT|Porto|Порту
canary|Atlantic/Canary|ES|Canary Islands|Канарские острова|Quần đảo Canary|tenerife,gran canaria,тенерифе
reykjavik|Atlantic/Reykjavik|IS|Reykjavík|Рейкьявик
accra|Africa/Accra|GH|Accra|Аккра
dakar|Africa/Dakar|SN|Dakar|Дакар
azores|Atlantic/Azores|PT|Azores|Азорские острова
praia|Atlantic/Cape_Verde|CV|Praia|Прая
nuuk|America/Godthab|GL|Nuuk|Нуук
southgeorgia|Atlantic/South_Georgia|GS|South Georgia|Южная Георгия
saopaulo|America/Sao_Paulo|BR|São Paulo|Сан-Паулу
rio|America/Sao_Paulo|BR|Rio de Janeiro|Рио-де-Жанейро
brasilia|America/Sao_Paulo|BR|Brasília|Бразилиа
manaus|America/Manaus|BR|Manaus|Манаус
buenosaires|America/Buenos_Aires|AR|Buenos Aires|Буэнос-Айрес
cordoba|America/Buenos_Aires|AR|Córdoba|Кордова
montevideo|America/Montevideo|UY|Montevideo|Монтевидео
santiago|America/Santiago|CL|Santiago|Сантьяго
asuncion|America/Asuncion|PY|Asunción|Асунсьон
stjohns|America/St_Johns|CA|St. John's|Сент-Джонс||~newfoundland,~ньюфаундленд
halifax|America/Halifax|CA|Halifax|Галифакс||~nova scotia
lapaz|America/La_Paz|BO|La Paz|Ла-Пас
caracas|America/Caracas|VE|Caracas|Каракас
santodomingo|America/Santo_Domingo|DO|Santo Domingo|Санто-Доминго
sanjuan|America/Puerto_Rico|PR|San Juan|Сан-Хуан
havana|America/Havana|CU|Havana|Гавана|La Habana
newyork|America/New_York|US|New York|Нью-Йорк||nyc,new york city,brooklyn,нью йорк сити,~new jersey
boston|America/New_York|US|Boston|Бостон||~massachusetts
washington|America/New_York|US|Washington, DC|Вашингтон||washington,washington dc,dc
philadelphia|America/New_York|US|Philadelphia|Филадельфия||~pennsylvania
atlanta|America/New_York|US|Atlanta|Атланта||~georgia,~georgia usa,~джорджия
miami|America/New_York|US|Miami|Майами||~florida,~флорида
orlando|America/New_York|US|Orlando|Орландо||~florida,~флорида
detroit|America/Detroit|US|Detroit|Детройт||~michigan
toronto|America/Toronto|CA|Toronto|Торонто||~ontario,~онтарио
ottawa|America/Toronto|CA|Ottawa|Оттава||~ontario,~онтарио
montreal|America/Toronto|CA|Montréal|Монреаль||~quebec,~квебек
bogota|America/Bogota|CO|Bogotá|Богота
medellin|America/Bogota|CO|Medellín|Медельин
lima|America/Lima|PE|Lima|Лима
quito|America/Guayaquil|EC|Quito|Кито
panama|America/Panama|PA|Panama City|Панама||panama
kingston|America/Jamaica|JM|Kingston|Кингстон
cancun|America/Cancun|MX|Cancún|Канкун
chicago|America/Chicago|US|Chicago|Чикаго||~illinois
houston|America/Chicago|US|Houston|Хьюстон||~texas,~техас
dallas|America/Chicago|US|Dallas|Даллас||~texas,~техас
austin|America/Chicago|US|Austin|Остин||~texas,~техас
minneapolis|America/Chicago|US|Minneapolis|Миннеаполис||~minnesota
neworleans|America/Chicago|US|New Orleans|Новый Орлеан||~louisiana
nashville|America/Chicago|US|Nashville|Нэшвилл||~tennessee
winnipeg|America/Winnipeg|CA|Winnipeg|Виннипег||~manitoba,~манитоба
regina|America/Regina|CA|Regina|Реджайна||~saskatchewan,saskatoon
mexicocity|America/Mexico_City|MX|Mexico City|Мехико||mexico df,cdmx
guadalajara|America/Mexico_City|MX|Guadalajara|Гвадалахара
guatemala|America/Guatemala|GT|Guatemala City|Гватемала||guatemala city
sanjose-cr|America/Costa_Rica|CR|San José|Сан-Хосе
sansalvador|America/El_Salvador|SV|San Salvador|Сан-Сальвадор
galapagos|Pacific/Galapagos|EC|Galápagos|Галапагосы
denver|America/Denver|US|Denver|Денвер||~colorado,~колорадо
saltlake|America/Denver|US|Salt Lake City|Солт-Лейк-Сити||~utah,~юта
phoenix|America/Phoenix|US|Phoenix|Финикс||~arizona,~аризона
calgary|America/Edmonton|CA|Calgary|Калгари||~alberta,~альберта
edmonton|America/Edmonton|CA|Edmonton|Эдмонтон||~alberta,~альберта
yellowknife|America/Yellowknife|CA|Yellowknife|Йеллоунайф||~northwest territories
vancouver|America/Vancouver|CA|Vancouver|Ванкувер||~british columbia,~bc,~британская колумбия
victoria|America/Vancouver|CA|Victoria|Виктория||~british columbia,~bc,~британская колумбия
whitehorse|America/Whitehorse|CA|Whitehorse|Уайтхорс||~yukon,~юкон
losangeles|America/Los_Angeles|US|Los Angeles|Лос-Анджелес||la,~california,~калифорния
sanfrancisco|America/Los_Angeles|US|San Francisco|Сан-Франциско||sf,bay area,~california,~калифорния
sanjose-us|America/Los_Angeles|US|San Jose|Сан-Хосе (Калифорния)||~california,~калифорния
sandiego|America/Los_Angeles|US|San Diego|Сан-Диего||~california,~калифорния
seattle|America/Los_Angeles|US|Seattle|Сиэтл||~washington,~washington state
portland|America/Los_Angeles|US|Portland|Портленд||~oregon,~орегон
lasvegas|America/Los_Angeles|US|Las Vegas|Лас-Вегас||vegas,вегас,~nevada,~невада
tijuana|America/Tijuana|MX|Tijuana|Тихуана
anchorage|America/Anchorage|US|Anchorage|Анкоридж||~alaska,~аляска
gambier|Pacific/Gambier|PF|Gambier Islands|Острова Гамбье
marquesas|Pacific/Marquesas|PF|Marquesas Islands|Маркизские острова|Quần đảo Marquises
honolulu|Pacific/Honolulu|US|Honolulu|Гонолулу||~hawaii,~гавайи
tahiti|Pacific/Tahiti|PF|Tahiti|Таити||papeete
rarotonga|Pacific/Rarotonga|CK|Rarotonga|Раротонга
pagopago|Pacific/Pago_Pago|AS|Pago Pago|Паго-Паго
niue|Pacific/Niue|NU|Niue|Ниуэ
baker|Etc/GMT+12||Baker Island|Остров Бейкер|Đảo Baker|howland,utc 12
andorra|Europe/Andorra|AD|Andorra la Vella|Андорра-ла-Велья
antigua|America/Antigua|AG|Antigua|Антигуа
anguilla|America/Anguilla|AI|Anguilla|Ангилья
luanda|Africa/Luanda|AO|Luanda|Луанда
aruba|America/Aruba|AW|Aruba|Аруба
mariehamn|Europe/Mariehamn|AX|Mariehamn|Мариехамн
bridgetown|America/Barbados|BB|Bridgetown|Бриджтаун
ouagadougou|Africa/Ouagadougou|BF|Ouagadougou|Уагадугу
manama|Asia/Bahrain|BH|Manama|Манама
bujumbura|Africa/Bujumbura|BI|Bujumbura|Бужумбура
cotonou|Africa/Porto-Novo|BJ|Cotonou|Котону||porto novo
stbarth|America/St_Barthelemy|BL|Saint Barthélemy|Сен-Бартелеми||st barts
bermuda|Atlantic/Bermuda|BM|Bermuda|Бермуды
brunei|Asia/Brunei|BN|Bandar Seri Begawan|Бандар-Сери-Бегаван
bonaire|America/Kralendijk|BQ|Bonaire|Бонайре
nassau|America/Nassau|BS|Nassau|Нассау
gaborone|Africa/Gaborone|BW|Gaborone|Габороне
belize|America/Belize|BZ|Belize City|Белиз
bangui|Africa/Bangui|CF|Bangui|Банги
brazzaville|Africa/Brazzaville|CG|Brazzaville|Браззавиль
lubumbashi|Africa/Lubumbashi|CD|Lubumbashi|Лубумбаши
abidjan|Africa/Abidjan|CI|Abidjan|Абиджан
douala|Africa/Douala|CM|Douala|Дуала||yaounde,яунде
curacao|America/Curacao|CW|Curaçao|Кюрасао
christmasisland|Indian/Christmas|CX|Christmas Island|Остров Рождества|Đảo Giáng Sinh
cocos|Indian/Cocos|CC|Cocos Islands|Кокосовые острова|Quần đảo Cocos
djibouti|Africa/Djibouti|DJ|Djibouti|Джибути
dominica|America/Dominica|DM|Dominica|Доминика
laayoune|Africa/El_Aaiun|EH|Laayoune|Эль-Аюн
asmara|Africa/Asmera|ER|Asmara|Асмэра
stanley|Atlantic/Stanley|FK|Stanley|Стэнли
pohnpei|Pacific/Ponape|FM|Pohnpei|Понпеи
chuuk|Pacific/Truk|FM|Chuuk|Чуук
torshavn|Atlantic/Faeroe|FO|Tórshavn|Торсхавн
libreville|Africa/Libreville|GA|Libreville|Либревиль
grenada|America/Grenada|GD|Grenada|Гренада
cayenne|America/Cayenne|GF|Cayenne|Кайенна
guernsey|Europe/Guernsey|GG|Guernsey|Гернси
gibraltar|Europe/Gibraltar|GI|Gibraltar|Гибралтар
banjul|Africa/Banjul|GM|Banjul|Банжул
conakry|Africa/Conakry|GN|Conakry|Конакри
guadeloupe|America/Guadeloupe|GP|Guadeloupe|Гваделупа
malabo|Africa/Malabo|GQ|Malabo|Малабо
bissau|Africa/Bissau|GW|Bissau|Бисау
georgetown|America/Guyana|GY|Georgetown|Джорджтаун
tegucigalpa|America/Tegucigalpa|HN|Tegucigalpa|Тегусигальпа
portauprince|America/Port-au-Prince|HT|Port-au-Prince|Порт-о-Пренс
douglas|Europe/Isle_of_Man|IM|Isle of Man|Остров Мэн|Đảo Man|douglas
jersey|Europe/Jersey|JE|Jersey|Джерси
moroni|Indian/Comoro|KM|Moroni|Морони
stkitts|America/St_Kitts|KN|Saint Kitts|Сент-Китс
cayman|America/Cayman|KY|Cayman Islands|Каймановы острова|Quần đảo Cayman
stlucia|America/St_Lucia|LC|Saint Lucia|Сент-Люсия
vaduz|Europe/Vaduz|LI|Vaduz|Вадуц
monrovia|Africa/Monrovia|LR|Monrovia|Монровия
maseru|Africa/Maseru|LS|Maseru|Масеру
luxembourg|Europe/Luxembourg|LU|Luxembourg|Люксембург
tripoli|Africa/Tripoli|LY|Tripoli|Триполи
monaco|Europe/Monaco|MC|Monaco|Монако
stmartin|America/Marigot|MF|Saint Martin|Сен-Мартен
antananarivo|Indian/Antananarivo|MG|Antananarivo|Антананариву
majuro|Pacific/Majuro|MH|Majuro|Маджуро
skopje|Europe/Skopje|MK|Skopje|Скопье
bamako|Africa/Bamako|ML|Bamako|Бамако
macau|Asia/Macau|MO|Macau|Макао|Ma Cao|macao
saipan|Pacific/Saipan|MP|Saipan|Сайпан
martinique|America/Martinique|MQ|Martinique|Мартиника
nouakchott|Africa/Nouakchott|MR|Nouakchott|Нуакшот
montserrat|America/Montserrat|MS|Montserrat|Монтсеррат
valletta|Europe/Malta|MT|Valletta|Валлетта
lilongwe|Africa/Blantyre|MW|Lilongwe|Лилонгве||blantyre
maputo|Africa/Maputo|MZ|Maputo|Мапуту
windhoek|Africa/Windhoek|NA|Windhoek|Виндхук
niamey|Africa/Niamey|NE|Niamey|Ниамей
managua|America/Managua|NI|Managua|Манагуа
nauru|Pacific/Nauru|NR|Nauru|Науру
miquelon|America/Miquelon|PM|Saint-Pierre|Сен-Пьер||miquelon
pitcairn|Pacific/Pitcairn|PN|Pitcairn|Питкэрн
gaza|Asia/Gaza|PS|Gaza|Газа
ramallah|Asia/Hebron|PS|Ramallah|Рамалла||hebron,хеврон,west bank
palau|Pacific/Palau|PW|Palau|Палау
kigali|Africa/Kigali|RW|Kigali|Кигали
seychelles|Indian/Mahe|SC|Victoria (Seychelles)|Виктория (Сейшелы)||mahe,маэ
khartoum|Africa/Khartoum|SD|Khartoum|Хартум
sthelena|Atlantic/St_Helena|SH|Saint Helena|Остров Святой Елены
longyearbyen|Arctic/Longyearbyen|SJ|Longyearbyen|Лонгйир
bratislava|Europe/Bratislava|SK|Bratislava|Братислава
freetown|Africa/Freetown|SL|Freetown|Фритаун
sanmarino|Europe/San_Marino|SM|San Marino|Сан-Марино
mogadishu|Africa/Mogadishu|SO|Mogadishu|Могадишо
paramaribo|America/Paramaribo|SR|Paramaribo|Парамарибо
juba|Africa/Juba|SS|Juba|Джуба
saotome|Africa/Sao_Tome|ST|São Tomé|Сан-Томе
sintmaarten|America/Lower_Princes|SX|Sint Maarten|Синт-Мартен
mbabane|Africa/Mbabane|SZ|Mbabane|Мбабане
grandturk|America/Grand_Turk|TC|Grand Turk|Гранд-Терк
ndjamena|Africa/Ndjamena|TD|N’Djamena|Нджамена
lome|Africa/Lome|TG|Lomé|Ломе
tokelau|Pacific/Fakaofo|TK|Tokelau|Токелау
dili|Asia/Dili|TL|Dili|Дили
portofspain|America/Port_of_Spain|TT|Port of Spain|Порт-оф-Спейн
funafuti|Pacific/Funafuti|TV|Funafuti|Фунафути
vatican|Europe/Vatican|VA|Vatican City|Ватикан|Thành Vatican
stvincent|America/St_Vincent|VC|Saint Vincent|Сент-Винсент
tortola|America/Tortola|VG|Tortola|Тортола
stthomas|America/St_Thomas|VI|Saint Thomas|Сент-Томас
portvila|Pacific/Efate|VU|Port Vila|Порт-Вила
wallis|Pacific/Wallis|WF|Wallis and Futuna|Уоллис и Футуна
sanaa|Asia/Aden|YE|Sanaa|Сана||aden,аден
mayotte|Indian/Mayotte|YT|Mayotte|Майотта
lusaka|Africa/Lusaka|ZM|Lusaka|Лусака
`;

// Which city comes first when only the country is typed: the best known ones, one for each time first.
const ORDER = {
  US: 'newyork losangeles chicago denver phoenix anchorage honolulu washington sanfrancisco houston miami boston seattle',
  CA: 'toronto vancouver montreal calgary winnipeg halifax regina stjohns whitehorse yellowknife ottawa edmonton',
  RU: 'moscow petersburg novosibirsk yekaterinburg samara kaliningrad omsk krasnoyarsk irkutsk yakutsk vladivostok magadan petropavlovsk kazan',
  AU: 'sydney melbourne brisbane perth adelaide darwin', BR: 'saopaulo rio brasilia manaus', MX: 'mexicocity guadalajara cancun tijuana',
  ID: 'jakarta bali jayapura', CN: 'beijing', NZ: 'auckland', ES: 'madrid barcelona canary', PT: 'lisbon azores porto', EC: 'quito galapagos',
  KZ: 'astana almaty', KI: 'tarawa kiritimati', CD: 'kinshasa lubumbashi', PF: 'tahiti marquesas gambier',
};
// Short and everyday names of countries, added to the full ones the browser supplies in English, Russian and Vietnamese.
const COUNTRY_WORDS = `
US|usa,us,u s a,america,united states of america,states,the states,сша,америка,штаты,соединенные штаты америки,my,hoa ky,nuoc my
GB|uk,u k,britain,great britain,england,united kingdom,англия,британия,соединенное королевство,anh,vuong quoc anh,nuoc anh
RU|russian federation,рф,российская федерация,nga|CA|canada,канада,gia na dai|AU|australia,австралия,uc,nuoc uc|NZ|nz,new zealand,новая зеландия,tan tay lan
GE|georgia,sakartvelo,грузия,gruzia|VN|vietnam,viet nam,vn,вьетнам|KR|korea,south korea,корея,южная корея,han quoc,han|KP|north korea,северная корея,bac trieu tien,bac han
CN|china,prc,китай,кнр,trung quoc|JP|japan,япония,nhat,nhat ban|TW|taiwan,тайвань,dai loan|HK|hong kong,гонконг|MO|macau,macao,макао,ma cao
DE|germany,deutschland,германия,duc,nuoc duc|FR|france,франция,phap,nuoc phap|IT|italy,италия,y,nuoc y|ES|spain,испания,tay ban nha|PT|portugal,португалия,bo dao nha
NL|holland,netherlands,the netherlands,голландия,нидерланды,ha lan|CZ|czech republic,czechia,чехия,sec,cong hoa sec|TR|turkey,turkiye,турция,tho nhi ky
AE|uae,emirates,united arab emirates,оаэ,эмираты,uae|ZA|south africa,юар,южная африка,nam phi|BY|belarus,беларусь,белоруссия|MD|moldova,молдова,молдавия
KG|kyrgyzstan,киргизия,кыргызстан|TM|turkmenistan,туркмения,туркменистан|TJ|tajikistan,таджикистан|MM|burma,myanmar,мьянма,бирма,mien dien
UA|ukraine,украина,україна|IE|ireland,republic of ireland,ирландия,ai len|CH|switzerland,швейцария,thuy si|SE|sweden,швеция,thuy dien|DK|denmark,дания,dan mach
AT|austria,австрия,ao|BE|belgium,бельгия,bi|PL|poland,польша,ba lan|FI|finland,финляндия,phan lan|NO|norway,норвегия,na uy|GR|greece,греция,hy lap
TH|thailand,таиланд,тайланд,thai,thai lan|KH|cambodia,камбоджа,campuchia|LA|laos,лаос,lao|SG|singapore,сингапур|PH|philippines,the philippines,филиппины,phi luat tan
IN|india,индия,an do|MN|mongolia,монголия,mong co|EG|egypt,египет,ai cap|IL|israel,израиль|SA|saudi arabia,saudi,саудовская аравия,a rap saudi,a rap xe ut
MX|mexico,мексика|BR|brazil,brasil,бразилия|AR|argentina,аргентина|CU|cuba,куба|MA|morocco,марокко,ma roc,maroc|CD|congo,drc,конго,дрк|CG|congo,конго
CI|ivory coast,cote divoire,кот дивуар,bo bien nga|CV|cabo verde,cape verde|MK|macedonia,north macedonia,македония,северная македония|BA|bosnia,босния
TL|east timor,timor leste,восточный тимор,dong timor|SZ|swaziland,eswatini,свазиленд,эсватини|DO|dominican republic,доминикана|TT|trinidad,trinidad tobago,тринидад
PS|palestine,палестина|KN|saint kitts nevis|LC|saint lucia|VC|saint vincent|VA|vatican,ватикан|BS|the bahamas,багамы|SC|seychelles,сейшелы|MV|maldives,мальдивы
WS|samoa,самоа|FO|faroe islands,фареры|FK|falklands|VI|us virgin islands,virgin islands|VG|british virgin islands,virgin islands|SK|slovakia,словакия`;

export const CITIES = RAW.trim().split('\n').map(l => {
  const [key, zone, cc, en, ru, vi, more] = l.split('|');
  const words = more ? more.split(',') : [];
  // aliases: other names of the city; regions (written with ~): a state or province around it
  return { key, zone, cc, en, ru, vi: vi || en, aliases: words.filter(w => w[0] !== '~'), regions: words.filter(w => w[0] === '~').map(w => w.slice(1)) };
});
export const BY_KEY = new Map(CITIES.map(c => [c.key, c]));
export const RANK = new Map(Object.values(ORDER).flatMap(o => o.split(' ').map((k, i) => [k, i])));
export const COUNTRIES = new Map();
{ const w = COUNTRY_WORDS.trim().split(/[|\n]/); for (let i = 0; i < w.length; i += 2) COUNTRIES.set(w[i], w[i + 1].split(',')); }
