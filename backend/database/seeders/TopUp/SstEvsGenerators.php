<?php

namespace Database\Seeders\TopUp;

use Database\Seeders\TopUp\GenHelper as G;

/** Generators for all 32 Social Science (SST) + 12 Social Studies & EVS (SST) subtopics (44 pairs total). */
final class SstEvsGenerators
{
    /** @return array<string, callable(int): ?array> */
    public static function all(): array
    {
        $g = [];

        /* ========================================================= PRIMARY EVS (1-5) */
        $bodySensesHealth = G::conceptBank('Human Body, Senses & Healthy Habits', [
            ['Eyes (Sense of Sight)', 'Help us see colours, shapes, sizes and read books', 'Protected by eyelids and eyelashes', 'easy'],
            ['Ears (Sense of Hearing)', 'Help us hear soft whispers, music and loud warning sounds', 'Also help maintain body balance', 'easy'],
            ['Nose (Sense of Smell)', 'Detects pleasant flower scents or warning odours like smoke and also helps us breathe', 'Connects to lungs', 'easy'],
            ['Tongue (Sense of Taste)', 'Has taste buds to distinguish sweet, salty, sour and bitter flavours', 'Also helps in speaking and chewing', 'easy'],
            ['Skin (Sense of Touch)', 'Largest sense organ covering the body; senses heat, cold, pain and texture', 'Protects internal organs', 'easy'],
            ['Heart', 'Muscular organ inside the chest that pumps blood throughout the body', 'Beats continuously day and night', 'easy'],
            ['Lungs', 'Pair of spongy organs inside the ribcage used for breathing in oxygen', 'Release carbon dioxide when exhaling', 'easy'],
            ['Brain', 'Control centre inside the skull that helps us think, remember and feel', 'Connected to nerves', 'easy'],
            ['Skeleton (Bones)', 'Hard internal framework of 206 adult bones giving shape and protecting soft organs', 'Skull protects brain; ribs protect heart', 'medium'],
            ['Brushing Teeth Twice Daily', 'Prevents tooth decay and cavities by removing trapped sugar and germs', 'Done morning and before bed', 'easy'],
            ['Washing Hands Before Meals', 'Removes invisible germs and dirt so we do not fall ill', 'Use soap and clean water for 20 seconds', 'easy'],
            ['Balanced Diet', 'Meals containing carbohydrates, proteins, fats, vitamins and minerals in right proportions', 'Supports growth and immunity', 'medium'],
            ['Regular Exercise & Sleep', 'Keeps muscles strong, boosts energy and helps the body repair overnight', 'Children need 8–10 hours of sleep', 'easy'],
            ['Trimming Nails Regularly', 'Stops dirt and germs from hiding underneath fingernails', 'Key personal hygiene habit', 'easy'],
            ['Covering Mouth While Sneezing', 'Prevents cold and flu droplets from spreading to classmates', 'Use handkerchief or elbow', 'easy'],
            ['Drinking Safe Clean Water', 'Prevents water-borne diseases such as cholera and typhoid', 'Boil or filter unsafe water', 'medium'],
            ['Stomach', 'J-shaped muscular bag where food mixes with digestive juices', 'Breaks down food into simpler form', 'medium'],
            ['Muscles', 'Soft tissues attached to bones that contract and relax to move body parts', 'Work in pairs', 'medium'],
        ]);

        $foodWaterShelter = G::conceptBank('Food, Water & Shelter', [
            ['Energy-Giving Foods (Carbohydrates & Fats)', 'Rice, wheat, potatoes, bread and butter provide quick daily energy', 'Needed for running and playing', 'easy'],
            ['Body-Building Foods (Proteins)', 'Pulses, milk, eggs, fish and paneer help children grow and repair muscles', 'Essential during growing years', 'easy'],
            ['Protective Foods (Vitamins & Minerals)', 'Fresh fruits and green leafy vegetables protect the body from illnesses', 'Vitamin C boosts immunity', 'easy'],
            ['Plant Food Sources', 'Roots (carrot), stems (potato), leaves (spinach), fruits (mango) and seeds (wheat)', 'Plants make food using sunlight', 'easy'],
            ['Animal Food Sources', 'Milk, curd, cheese, honey, eggs and meat obtained from animals', 'Honey is made by honeybees from nectar', 'easy'],
            ['Igloo', 'Dome-shaped shelter built from blocks of packed snow in freezing polar regions', 'Traps warm air inside', 'easy'],
            ['Stilt House', 'House built high on wooden/bamboo poles above ground in flood-prone heavy-rain areas', 'Common in parts of Assam', 'medium'],
            ['Houseboat (Shikara / Kettuvallam)', 'Floating wooden house on lakes and backwaters (e.g. Dal Lake in Kashmir & Kerala)', 'Popular tourist shelter on water', 'medium'],
            ['Tent', 'Portable temporary shelter made of canvas or nylon cloth used by campers and soldiers', 'Easy to fold and carry', 'easy'],
            ['Pucca vs Kutcha House', 'Pucca houses use brick, cement and steel (strong); kutcha houses use mud, straw and bamboo', 'Pucca withstands storms better', 'easy'],
            ['Evaporation in Water Cycle', 'Sun’s heat turns liquid water from rivers and oceans into invisible water vapour', 'Vapour rises into the sky', 'easy'],
            ['Condensation in Water Cycle', 'Water vapour cools high up in the sky and turns into tiny droplets forming clouds', 'Opposite of evaporation', 'medium'],
            ['Precipitation', 'Water falling back from heavy clouds to Earth as rain, snow or hail', 'Refills rivers, lakes and groundwater', 'medium'],
            ['Rainwater Harvesting', 'Collecting and storing rooftop rainwater in tanks or underground pits for future use', 'Saves water and recharges borewells', 'medium'],
            ['Sloping Roofs in Mountain Houses', 'Slanted roofs let heavy snow and rain slide off easily without damaging the roof', 'Found in Shimla and Manali', 'medium'],
            ['Saving Water at Home', 'Turning off taps while brushing and fixing leaking pipes immediately', 'Every drop counts', 'easy'],
            ['Caravan', 'House on wheels pulled by a vehicle or animals for nomadic families', 'Mobile shelter', 'medium'],
            ['Calcium for Bones', 'Mineral found abundantly in milk and curd that makes bones and teeth strong', 'Dairy products are rich sources', 'easy'],
        ]);

        $plantsAnimals = G::conceptBank('Plants, Animals & Habitats', [
            ['Roots of a Plant', 'Hold the plant firmly in the soil and absorb water and dissolved minerals', 'Usually grow underground', 'easy'],
            ['Stem of a Plant', 'Supports branches and leaves and transports water up and food down', 'Acts like the plant’s highway', 'easy'],
            ['Leaves (Food Factory)', 'Green blades containing chlorophyll that make food via photosynthesis', 'Release oxygen through stomata', 'easy'],
            ['Flowers & Fruits', 'Flowers help in reproduction and later develop into fruits containing seeds', 'Seeds grow into new plants', 'easy'],
            ['Trees vs Shrubs vs Herbs', 'Trees have thick woody trunks (banyan); shrubs are bushy (rose); herbs are soft green (mint)', 'Creepers grow along ground (pumpkin)', 'easy'],
            ['Domestic Animals', 'Animals tamed by humans for milk, wool, transport or farm work (cow, sheep, horse)', 'Live on farms or near homes', 'easy'],
            ['Wild Animals', 'Animals living naturally in forests, grasslands or oceans without human care (lion, tiger, elephant)', 'Find their own food and shelter', 'easy'],
            ['Herbivores', 'Plant-eating animals with flat grinding teeth (cow, deer, giraffe, rabbit)', 'Eat grass, leaves and fruits', 'easy'],
            ['Carnivores', 'Flesh-eating animals with sharp pointed canines and claws (lion, tiger, eagle)', 'Hunt other animals', 'easy'],
            ['Omnivores', 'Animals that eat both plants and animal food (bear, crow, dog, humans)', 'Versatile diet', 'easy'],
            ['Terrestrial vs Aquatic Habitats', 'Terrestrial means land habitats (forest, desert); aquatic means water habitats (pond, ocean)', 'Fish use gills in aquatic habitat', 'easy'],
            ['Amphibians (Frog, Salamander)', 'Animals that can live comfortably both on land and in water', 'Breathe through lungs on land and moist skin in water', 'medium'],
            ['Camel (Ship of the Desert)', 'Broad padded feet prevent sinking in sand; hump stores fat and survives long without water', 'Adapted to hot desert habitat', 'medium'],
            ['Polar Bear Adaptation', 'Thick white fur and fat layer (blubber) keep it warm and camouflaged in snowy Arctic', 'Cold habitat adaptation', 'medium'],
            ['Aquatic Plant (Lotus)', 'Hollow light stems and waxy broad floating leaves keep it afloat without rotting', 'Water habitat adaptation', 'hard'],
            ['Climbers (Money Plant, Pea)', 'Plants with weak stems that climb up walls or sticks using tendrils', 'Need external support', 'medium'],
            ['Nocturnal Animals', 'Animals active mostly at night (owl, bat) with sharp night vision or echolocation', 'Sleep during daylight', 'hard'],
            ['Pet Animals', 'Friendly animals kept at home for companionship (dog, cat, parrot, goldfish)', 'Need proper care and vet visits', 'easy'],
        ]);

        $weatherSkyFamily = G::conceptBank('Weather, Sky, Air & Family', [
            ['Nuclear Family', 'Small family consisting of parents and their children living together', 'Common in cities', 'easy'],
            ['Joint Family', 'Large family where grandparents, parents, uncles, aunts and cousins live under one roof', 'Strong mutual support', 'easy'],
            ['Air Occupies Space & Has Weight', 'An inflated balloon gets bigger and heavier than an empty deflated balloon', 'Properties of air', 'easy'],
            ['Air Needed for Burning', 'A candle covered by an inverted glass goes out once oxygen inside is used up', 'Oxygen supports combustion', 'medium'],
            ['Wind vs Breeze vs Storm', 'Moving air is wind; gentle cool wind is breeze; very strong destructive wind with rain is storm', 'Measured by anemometer', 'easy'],
            ['Summer Season', 'Hot sunny days; people wear light cotton clothes and drink cool water/juices', 'Longest days in May–June', 'easy'],
            ['Monsoon (Rainy Season)', 'Dark rain clouds bring showers essential for crops and refilling rivers', 'Use umbrellas and raincoats', 'easy'],
            ['Winter Season', 'Cold days and chilly nights; people wear woollen sweaters and sit in warm sunlight', 'December–January in India', 'easy'],
            ['The Sun (Our Nearest Star)', 'Huge ball of glowing hot gases giving Earth light and heat every day', 'Centre of our Solar System', 'easy'],
            ['The Moon (Earth’s Natural Satellite)', 'Orbits Earth and reflects sunlight; appears to change shape (phases) over ~29 days', 'Full Moon = Purnima; New Moon = Amavasya', 'medium'],
            ['Day and Night Cycle', 'Caused by Earth spinning (rotating) on its own axis once every 24 hours', 'Side facing Sun has day', 'medium'],
            ['Stars & Constellations', 'Distant glowing suns twinkling at night; groups forming patterns (e.g. Ursa Major / Saptarishi)', 'Pole Star (Dhruva) points North', 'medium'],
            ['Rainbow Colours (VIBGYOR)', 'Appears opposite the Sun when sunlight passes through falling raindrops', '7 colours from Violet to Red', 'easy'],
            ['Maternal vs Paternal Relatives', 'Maternal = mother’s side (Nana, Nani, Mama); Paternal = father’s side (Dada, Dadi, Chacha)', 'Family tree terms', 'easy'],
            ['Sharing Chores in Family', 'Helping parents with tidying, watering plants and caring for elders builds harmony', 'Teamwork at home', 'easy'],
            ['Respecting Elders', 'Listening politely and helping grandparents shows good family values', 'Core social habit', 'easy'],
            ['Nitrogen & Oxygen in Air', 'Air is roughly 78% Nitrogen and 21% Oxygen, plus 1% CO₂, argon and water vapour', 'Mixture of gases', 'hard'],
            ['Shadow Formation', 'Dark patch formed when an opaque object blocks the path of light; shortest at noon', 'Longest in morning & evening', 'medium'],
        ]);

        $evsMap = [
            'Human Body Parts & Senses' => $bodySensesHealth,
            'Healthy Habits & Cleanliness' => $bodySensesHealth,
            'Family Relationships & Types' => $weatherSkyFamily,
            'Sources of Food & Nutrients' => $foodWaterShelter,
            'Different Types of Houses' => $foodWaterShelter,
            'Water Cycle & Conservation' => $foodWaterShelter,
            'Parts of a Plant & Trees' => $plantsAnimals,
            'Domestic & Wild Animals' => $plantsAnimals,
            'Habitats & Animal Food Habits' => $plantsAnimals,
            'Air & Its Properties' => $weatherSkyFamily,
            'Summer, Monsoon & Winter' => $weatherSkyFamily,
            'Sun, Moon & Stars' => $weatherSkyFamily,
        ];
        foreach ($evsMap as $sub => $fn) {
            $g["Social Studies & EVS (SST)|{$sub}"] = $fn;
        }

        /* ========================================================= MIDDLE & SECONDARY SST (6-10) */
        $civics = G::conceptBank('Indian Polity & Civics', [
            ['Preamble of Indian Constitution', 'Declares India a Sovereign, Socialist, Secular, Democratic Republic assuring Justice, Liberty, Equality and Fraternity', 'Adopted on 26 November 1949; enforced 26 Jan 1950', 'easy'],
            ['Dr. B.R. Ambedkar', 'Chairman of the Drafting Committee of the Indian Constituent Assembly', 'Chief architect of the Constitution', 'easy'],
            ['Dr. Rajendra Prasad', 'Permanent President of the Constituent Assembly and first President of India', 'Elected Dec 1946', 'easy'],
            ['Fundamental Rights (Part III)', 'Six enforceable rights (Articles 14–32) including Equality, Freedom, Against Exploitation and Constitutional Remedies', 'Article 32 = Heart & Soul', 'easy'],
            ['Independent Judiciary & Judicial Review', 'Supreme Court & High Courts can strike down laws violating the Constitution without executive interference', 'Guardian of Fundamental Rights', 'medium'],
            ['Parliament of India', 'Consists of the President, Lok Sabha (House of the People) and Rajya Sabha (Council of States)', 'Bicameral legislature', 'easy'],
            ['How a Bill Becomes an Act', 'Passed by both Houses of Parliament and signed (assented to) by the President of India', 'Money Bills originate only in Lok Sabha', 'medium'],
            ['Federalism in India', 'Division of power between Union, State and Local (Panchayati Raj / Municipalities) governments across Union, State and Concurrent Lists', '7th Schedule lists subjects', 'medium'],
            ['73rd & 74th Constitutional Amendments (1992)', 'Gave constitutional status to Panchayati Raj (rural) and Municipalities (urban) with 1/3rd seats reserved for women', 'Third tier of decentralisation', 'hard'],
            ['Election Commission of India (ECI)', 'Independent constitutional body (Article 324) conducting free and fair elections to Parliament, State Assemblies and President', 'Issues Model Code of Conduct', 'easy'],
            ['Universal Adult Franchise', 'Every citizen aged 18 years or above has one equal vote regardless of caste, gender, religion or wealth', 'Reduced from 21 to 18 by 61st Amendment', 'easy'],
            ['National Political Party Criteria', 'Must win at least 6% valid votes in 4+ states (Lok Sabha/Assembly) + 4 LS seats, OR 2% LS seats from 3+ states', 'Recognised by ECI', 'hard'],
            ['Belgium Power-Sharing Model', 'Equal representation for Dutch and French ministers at centre plus Community Governments for culture/language', 'Prevented linguistic conflict', 'medium'],
            ['Sri Lanka Majoritarianism (1956)', 'Declared Sinhala as sole official language and favoured Sinhalas, alienating Tamils and sparking civil conflict', 'Contrast with Belgium accommodation', 'medium'],
            ['Accountable, Responsive & Legitimate Government', 'Democracy takes decisions through debate, transparency (RTI) and regular elections', 'Improves quality of decision-making', 'easy'],
            ['Right to Constitutional Remedies (Art. 32)', 'Allows citizens to move the Supreme Court directly via writs (Habeas Corpus, Mandamus, etc.) if rights are violated', 'Protects all other rights', 'medium'],
            ['Zero Hour & Question Hour', 'Parliamentary tools where MPs question ministers and hold the executive accountable', 'Checks government power', 'medium'],
            ['Coalition Government', 'Government formed by an alliance of two or more political parties when no single party wins an absolute majority', 'Promotes consensus politics', 'easy'],
        ]);

        $economics = G::conceptBank('Indian Economy & Development', [
            ['Primary Sector', 'Activities directly using natural resources such as agriculture, dairy, fishing, forestry and mining', 'Also called agriculture & allied sector', 'easy'],
            ['Secondary (Industrial) Sector', 'Transforms natural products into manufactured goods through factories and construction', 'Manufacturing & processing', 'easy'],
            ['Tertiary (Service) Sector', 'Provides support services like banking, transport, IT, healthcare and education rather than physical goods', 'Largest contributor to India’s GDP', 'easy'],
            ['Per Capita Income', 'Total national income divided by total population (used by World Bank to compare countries)', 'Hides income inequality inside a country', 'medium'],
            ['Human Development Index (HDI)', 'Published by UNDP; ranks countries on Life Expectancy (health), Years of Schooling (education) and Per Capita Income', 'Composite measure beyond income alone', 'medium'],
            ['Reserve Bank of India (RBI)', 'Central bank that issues currency notes and supervises formal-sector banks and credit rules', 'Ensures banks also lend to small farmers/borrowers', 'easy'],
            ['Formal vs Informal Credit', 'Formal (banks, cooperatives) charge fair regulated interest; informal (moneylenders) charge very high interest risking debt traps', 'Collateral is key barrier to formal loans', 'medium'],
            ['Self-Help Groups (SHGs)', 'Small rural groups (15–20 members, mostly women) pooling savings to give collateral-free affordable loans', 'Empowers rural women financially', 'medium'],
            ['Double Coincidence of Wants', 'Problem of barter where both parties must agree to sell and buy each other’s exact goods; eliminated by money', 'Money acts as medium of exchange', 'easy'],
            ['Disguised Unemployment', 'Situation where more people work on a farm than needed, so removing a few does not reduce total output', 'Common in rural Indian agriculture', 'medium'],
            ['Public Distribution System (PDS)', 'Government network of Fair Price Shops supplying subsidised food grains (wheat, rice, sugar) to ration card holders', 'Key pillar of food security', 'easy'],
            ['Buffer Stock (FCI)', 'Stock of wheat and rice procured by Food Corporation of India from surplus farmers at Minimum Support Price (MSP)', 'Distributed during shortages and to poor', 'medium'],
            ['Poverty Line', 'Minimum income or consumption expenditure needed to fulfil basic food, clothing and shelter needs', 'Multi-dimensional poverty also tracks health/schooling', 'easy'],
            ['MGNREGA (2005)', 'Guarantees 100 days of wage employment per year to every rural household willing to do unskilled manual work', 'Right to Work initiative', 'medium'],
            ['Gross Domestic Product (GDP)', 'Total monetary value of all final goods and services produced within a country during a particular year', 'Intermediate goods excluded to avoid double counting', 'hard'],
            ['Sustainable Development', 'Meeting present development needs without exhausting resources or harming future generations', 'Balances growth with environment', 'easy'],
            ['Demand Deposits', 'Money deposited in bank accounts that can be withdrawn on demand via cheques/UPI/ATMs', 'Forms part of modern money', 'medium'],
            ['Organised vs Unorganised Sector', 'Organised offers fixed hours, job security and paid leave; unorganised lacks regular terms and social benefits', 'Workers in unorganised need protection', 'easy'],
        ]);

        $geography = G::conceptBank('Indian Geography, Resources & Agriculture', [
            ['India’s Latitudinal & Longitudinal Extent', 'Mainland spans 8°4′N to 37°6′N and 68°7′E to 97°25′E; Standard Meridian is 82°30′E (Mirzapur)', 'Tropic of Cancer (23°30′N) divides India nearly equally', 'easy'],
            ['The Himalayas (Young Fold Mountains)', 'Three parallel ranges: Himadri (Great/Inner), Himachal (Lesser) and Shiwaliks (outermost)', 'Protects India from cold Central Asian winds', 'easy'],
            ['Northern Plains (Alluvial)', 'Formed by interplay of Indus, Ganga and Brahmaputra river systems; fertile Bhangar (old) & Khadar (new alluvium)', 'Densely populated agricultural belt', 'easy'],
            ['Peninsular Plateau', 'Oldest crystalline landmass composed of Central Highlands and Deccan Plateau; black regur soil', 'Rich in metallic minerals', 'medium'],
            ['Indian Monsoon & Coriolis Effect', 'Differential heating of land/sea creates low pressure over NW India; SW trade winds cross equator & deflect right', 'Causes June–September rainy season', 'hard'],
            ['Alluvial vs Black (Regur) Soil', 'Alluvial is ideal for wheat/rice/sugarcane; Black soil retains moisture and is ideal for cotton', 'Laterite develops under heavy leaching', 'easy'],
            ['Kharif Crops', 'Sown with onset of monsoon (June–July) and harvested in Sep–Oct (rice, maize, cotton, jowar, bajra)', 'Require abundant water & warmth', 'easy'],
            ['Rabi Crops', 'Sown in winter (Oct–Dec) and harvested in spring (April–June) (wheat, barley, peas, gram, mustard)', 'Supported by winter western disturbances', 'easy'],
            ['Zaid Season', 'Short summer season between Rabi and Kharif (watermelon, muskmelon, cucumber, fodder)', 'March to June', 'medium'],
            ['Bhakra Nangal & Hirakud Dams', 'Bhakra Nangal is on Sutlej river; Hirakud is on Mahanadi river (Odisha)', 'Multipurpose river valley projects', 'medium'],
            ['Ferrous vs Non-Ferrous Minerals', 'Ferrous contain iron (iron ore, manganese, chromite); non-ferrous do not (copper, bauxite, gold)', 'Chota Nagpur Plateau is mineral heartland', 'easy'],
            ['Bauxite Ore', 'Primary raw ore from which aluminium is extracted', 'Found heavily in Odisha (Panchpatmali)', 'medium'],
            ['Conventional vs Non-Conventional Energy', 'Conventional: coal, petroleum, natural gas (exhaustible); Non-conventional: solar, wind, tidal, biogas (renewable)', 'Solar & wind cut carbon emissions', 'easy'],
            ['Agro-Based vs Mineral-Based Industries', 'Cotton textile, jute and sugar use farm produce; iron-steel, cement and petrochemicals use minerals', 'Steel is a basic/key industry', 'easy'],
            ['Terrace Farming & Contour Ploughing', 'Soil conservation methods on hill slopes to slow water runoff and prevent gully erosion', 'Crucial in Himalayan states', 'medium'],
            ['Mawsynram & Rain Shadow', 'Mawsynram (Meghalaya) receives highest annual rainfall; leeward side of Western Ghats stays dry (rain shadow)', 'Orographic rainfall', 'medium'],
            ['Land Degradation Causes', 'Over-irrigation in Punjab/Haryana (salinity), mining in Jharkhand/Odisha, overgrazing in Gujarat/Rajasthan', 'Solved by afforestation & check dams', 'hard'],
            ['Water Scarcity Causes', 'Over-exploitation, unequal access and industrial pollution despite overall high rainfall in some regions', 'Needs watershed management', 'easy'],
        ]);

        $history = G::conceptBank('Indian & World History', [
            ['Battle of Plassey (1757) & Buxar (1764)', 'Marked rise of British East India Company political control and Diwani rights over Bengal, Bihar and Orissa', 'Transition from traders to rulers', 'easy'],
            ['Permanent Settlement vs Mahalwari vs Ryotwari', 'Permanent (Cornwallis, Zamindars); Ryotwari (Munro/Read, direct with peasants); Mahalwari (village/mahal headman)', 'Colonial land revenue systems', 'hard'],
            ['Revolt of 1857 Immediate Cause', 'Introduction of Enfield rifle greased cartridges rumoured to contain cow and pig fat; sparked at Meerut on 10 May 1857', 'Led by Mangal Pandey, Rani Lakshmibai, Kunwar Singh, Nana Saheb', 'easy'],
            ['Non-Cooperation Movement (1920–22)', 'Gandhiji’s mass boycott of British schools, courts, titles and foreign cloth; withdrawn after Chauri Chaura incident (1922)', 'Unified Khilafat and Swaraj causes', 'medium'],
            ['Civil Disobedience & Dandi Salt March (1930)', 'Gandhiji marched 240 miles from Sabarmati to Dandi to break the Salt Law, asserting collective defiance of unjust laws', 'Followed by Gandhi–Irwin Pact (1931)', 'easy'],
            ['French Revolution (1789)', 'Storming of the Bastille (14 July 1789), abolition of feudalism and Declaration of Rights of Man & Citizen', 'Slogan: Liberty, Equality, Fraternity', 'easy'],
            ['Estates System in Pre-1789 France', 'First Estate (Clergy) and Second Estate (Nobility) held privileges & tax exemptions; Third Estate (90%+ people) paid all taxes', 'Taille & Tithe taxes', 'medium'],
            ['Russian Revolution (1917)', 'February Revolution ended Tsar Nicholas II’s autocracy; October Revolution led by Vladimir Lenin & Bolsheviks established socialist rule', 'Slogan: Peace, Land, Bread', 'medium'],
            ['Rise of Nazism & Hitler (Germany)', 'Exploited humiliation of Treaty of Versailles (1919) and Great Depression (1929) using propaganda and Enabling Act (1933)', 'Led to totalitarian dictatorship & Holocaust', 'medium'],
            ['Rise of Nationalism in Europe (1848–71)', 'Frederic Sorrieu’s vision; Mazzini’s Young Italy; unification of Italy (Cavour/Garibaldi) and Germany (Bismarck’s Blood & Iron)', 'Nation-states replaced multi-national empires', 'hard'],
            ['Johannes Gutenberg & Print Revolution', 'Invented movable-type printing press in Europe (1440s), dramatically lowering book costs and spreading Renaissance/Reformation ideas', 'Diamond Sutra (868 AD) was earliest printed book in Japan', 'medium'],
            ['Vernacular Press Act (1878)', 'Colonial law enabling British government to censor and confiscate vernacular newspapers critical of British rule in India', 'Modelled on Irish Press Laws', 'hard'],
            ['Chola Administration & Temples', 'Famous for local village self-governance (Uttaramerur inscriptions), bronze Nataraja sculptures and Brihadishvara Temple', 'Strong naval trade', 'medium'],
            ['Delhi Sultanate & Mughal Architecture', 'Qutub Minar (Aibak/Iltutmish); Red Fort, Jama Masjid & Taj Mahal (Shah Jahan)', 'Indo-Islamic synthesis', 'easy'],
            ['Bhakti & Sufi Movements', 'Emphasised personal devotion to God, equality across castes and use of regional languages (Kabir, Nanak, Mirabai, Chisti)', 'Challenged rigid rituals', 'medium'],
            ['Poona Pact (1932)', 'Agreement between Mahatma Gandhi and Dr. B.R. Ambedkar giving reserved seats to Depressed Classes in general electorates', 'Replaced separate electorates', 'hard'],
            ['Quit India Movement (August 1942)', 'Gandhiji gave the clarion call "Do or Die" demanding immediate British withdrawal from India', 'Final mass national uprising', 'easy'],
            ['Doctrine of Lapse', 'Lord Dalhousie’s annexation policy taking over princely states without a natural male heir (Satara, Jhansi, Nagpur)', 'Major cause of 1857 resentment', 'medium'],
        ]);

        $sstMap = [
            'The Indian Constitution & Preamble' => $civics,
            'Constitutional Assembly & Framing of Indian Constitution' => $civics,
            'Judiciary & Fundamental Rights Protection' => $civics,
            'Parliamentary Democracy & Law Making' => $civics,
            'What is Democracy & Democratic Decision Making' => $civics,
            'Electoral Process & Election Commission of India' => $civics,
            'Federalism & Decentralisation in India' => $civics,
            'Political Parties, Functions & National Party Recognition' => $civics,
            'Power Sharing Mechanisms in Belgium & Sri Lanka' => $civics,
            'Economic Development, Per Capita Income & HDI' => $economics,
            'Sectors of Indian Economy (Primary, Secondary, Tertiary)' => $economics,
            'Money, Commercial Banking & Formal Credit' => $economics,
            'Poverty as a Challenge & Food Security System' => $economics,
            'Indias Geographic Location & Frontiers' => $geography,
            'Physiographic Divisions: Himalayas, Northern Plains, Peninsular Plateau' => $geography,
            'Monsoon Mechanism & Factors Influencing Climate' => $geography,
            'Land, Soil, Water & Natural Vegetation' => $geography,
            'Resource Planning & Soil Classification in India' => $geography,
            'Water Resources & Multipurpose River Valley Projects' => $geography,
            'Agriculture, Cropping Patterns & Industries' => $geography,
            'Commercial Crops, Food Grains & Agricultural Seasons' => $geography,
            'Mineral & Energy Resources' => $geography,
            'Manufacturing Industries & Mineral Distribution' => $geography,
            'Medieval Empires & Regional Kingdoms' => $history,
            'Colonial Rule & Company Governance' => $history,
            'The Revolt of 1857 & National Awakening' => $history,
            'Nationalism in India: Non-Cooperation & Civil Disobedience' => $history,
            'Rise of Nationalism in Europe & Liberalism' => $history,
            'The French Revolution & Storming of Bastille' => $history,
            'Socialism in Europe & Russian Revolution of 1917' => $history,
            'Nazism & Rise of Adolf Hitler in Germany' => $history,
            'Print Culture & The Modern World' => $history,
        ];
        foreach ($sstMap as $sub => $fn) {
            $g["Social Science (SST)|{$sub}"] = $fn;
        }

        return $g;
    }
}
