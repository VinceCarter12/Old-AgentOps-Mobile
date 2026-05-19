import { useState, useEffect, useRef } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  Image,
  Alert,
  Keyboard,
  ActivityIndicator,
  Animated,
  Modal,
  FlatList,
} from 'react-native';
import { Input, Text, YStack, XStack } from 'tamagui';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, Stack } from 'expo-router';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import NetInfo from '@react-native-community/netinfo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import { offlineSyncService } from '../../lib/offlineSync';
import {
  MapPin,
  Camera,
  Store,
  MapPinned,
  CheckCircle2,
  ArrowLeft,
  WifiOff,
} from '@tamagui/lucide-icons';

const THEME = {
  primary: '#58a375',
  primaryDark: '#1a1817',
  gradientStart: '#1a1817',
  gradientMiddle: '#2d4a3e',
  gradientEnd: '#58a375',
};

// Philippine Provinces
const PROVINCES = [
  'Abra', 'Agusan del Norte', 'Agusan del Sur', 'Aklan', 'Albay', 'Antique',
  'Apayao', 'Aurora', 'Basilan', 'Bataan', 'Batanes', 'Batangas', 'Benguet',
  'Biliran', 'Bohol', 'Bukidnon', 'Bulacan', 'Cagayan', 'Camarines Norte',
  'Camarines Sur', 'Camiguin', 'Capiz', 'Catanduanes', 'Cavite', 'Cebu',
  'Cotabato', 'Davao de Oro', 'Davao del Norte', 'Davao del Sur', 'Davao Occidental',
  'Davao Oriental', 'Dinagat Islands', 'Eastern Samar', 'Guimaras', 'Ifugao',
  'Ilocos Norte', 'Ilocos Sur', 'Iloilo', 'Isabela', 'Kalinga', 'La Union',
  'Laguna', 'Lanao del Norte', 'Lanao del Sur', 'Leyte', 'Maguindanao',
  'Marinduque', 'Masbate', 'Metro Manila', 'Misamis Occidental', 'Misamis Oriental',
  'Mountain Province', 'Negros Occidental', 'Negros Oriental', 'Northern Samar',
  'Nueva Ecija', 'Nueva Vizcaya', 'Occidental Mindoro', 'Oriental Mindoro',
  'Palawan', 'Pampanga', 'Pangasinan', 'Quezon', 'Quirino', 'Rizal', 'Romblon',
  'Samar', 'Sarangani', 'Siquijor', 'Sorsogon', 'South Cotabato', 'Southern Leyte',
  'Sultan Kudarat', 'Sulu', 'Surigao del Norte', 'Surigao del Sur', 'Tarlac',
  'Tawi-Tawi', 'Zambales', 'Zamboanga del Norte', 'Zamboanga del Sur', 'Zamboanga Sibugay'
].sort();

// Philippine Cities and Municipalities by Province
const CITIES_BY_PROVINCE: { [key: string]: string[] } = {
  'Abra': ['Bangued', 'Bucay', 'Dolores', 'La Paz', 'Lagayan', 'Langiden', 'Licuan-Baay', 'Luba', 'Malibcong', 'Manabo', 'Peñarrubia', 'Pidigan', 'Pilar', 'Sallapadan', 'San Isidro', 'San Juan', 'San Quintin', 'Tayum', 'Tineg', 'Tubo', 'Villaviciosa'],
  'Agusan del Norte': ['Butuan City', 'Cabadbaran', 'Buenavista', 'Carmen', 'Jabonga', 'Kitcharao', 'Las Nieves', 'Magallanes', 'Nasipit', 'Remedios T. Romualdez', 'Santiago', 'Tubay'],
  'Agusan del Sur': ['Bayugan', 'Bunawan', 'Esperanza', 'La Paz', 'Loreto', 'Prosperidad', 'Rosario', 'San Francisco', 'San Luis', 'Santa Josefa', 'Sibagat', 'Talacogon', 'Trento', 'Veruela'],
  'Aklan': ['Kalibo', 'Altavas', 'Balete', 'Banga', 'Batan', 'Buruanga', 'Ibajay', 'Lezo', 'Libacao', 'Madalag', 'Makato', 'Malay', 'Malinao', 'Nabas', 'New Washington', 'Numancia', 'Tangalan'],
  'Albay': ['Legazpi', 'Ligao', 'Tabaco', 'Bacacay', 'Camalig', 'Daraga', 'Guinobatan', 'Jovellar', 'Libon', 'Malilipot', 'Malinao', 'Manito', 'Oas', 'Pio Duran', 'Polangui', 'Rapu-Rapu', 'Santo Domingo', 'Tiwi'],
  'Antique': ['San Jose', 'Anini-y', 'Barbaza', 'Belison', 'Bugasong', 'Caluya', 'Culasi', 'Hamtic', 'Laua-an', 'Libertad', 'Pandan', 'Patnongon', 'San Remigio', 'Sebaste', 'Sibalom', 'Tibiao', 'Tobias Fornier', 'Valderrama'],
  'Apayao': ['Kabugao', 'Calanasan', 'Conner', 'Flora', 'Luna', 'Pudtol', 'Santa Marcela'],
  'Aurora': ['Baler', 'Casiguran', 'Dilasag', 'Dinalungan', 'Dingalan', 'Dipaculao', 'Maria Aurora', 'San Luis'],
  'Basilan': ['Isabela City', 'Lamitan', 'Akbar', 'Al-Barka', 'Hadji Mohammad Ajul', 'Hadji Muhtamad', 'Lantawan', 'Maluso', 'Sumisip', 'Tabuan-Lasa', 'Tipo-Tipo', 'Tuburan', 'Ungkaya Pukan'],
  'Bataan': ['Balanga', 'Abucay', 'Bagac', 'Dinalupihan', 'Hermosa', 'Limay', 'Mariveles', 'Morong', 'Orani', 'Orion', 'Pilar', 'Samal'],
  'Batanes': ['Basco', 'Itbayat', 'Ivana', 'Mahatao', 'Sabtang', 'Uyugan'],
  'Batangas': ['Batangas City', 'Lipa', 'Tanauan', 'Agoncillo', 'Alitagtag', 'Balayan', 'Balete', 'Bauan', 'Calaca', 'Calatagan', 'Cuenca', 'Ibaan', 'Laurel', 'Lemery', 'Lian', 'Lobo', 'Mabini', 'Malvar', 'Mataasnakahoy', 'Nasugbu', 'Padre Garcia', 'Rosario', 'San Jose', 'San Juan', 'San Luis', 'San Nicolas', 'San Pascual', 'Santa Teresita', 'Santo Tomas', 'Taal', 'Talisay', 'Taysan', 'Tingloy', 'Tuy'],
  'Benguet': ['Baguio', 'Atok', 'Bakun', 'Bokod', 'Buguias', 'Itogon', 'Kabayan', 'Kapangan', 'Kibungan', 'La Trinidad', 'Mankayan', 'Sablan', 'Tuba', 'Tublay'],
  'Biliran': ['Naval', 'Almeria', 'Biliran', 'Cabucgayan', 'Caibiran', 'Culaba', 'Kawayan', 'Maripipi'],
  'Bohol': ['Tagbilaran', 'Alburquerque', 'Alicia', 'Anda', 'Antequera', 'Baclayon', 'Balilihan', 'Batuan', 'Bilar', 'Buenavista', 'Calape', 'Candijay', 'Carmen', 'Catigbian', 'Clarin', 'Corella', 'Cortes', 'Dagohoy', 'Danao', 'Dauis', 'Dimiao', 'Duero', 'Garcia Hernandez', 'Getafe', 'Guindulman', 'Inabanga', 'Jagna', 'Lila', 'Loay', 'Loboc', 'Loon', 'Mabini', 'Maribojoc', 'Panglao', 'Pilar', 'Pres. Carlos P. Garcia', 'Sagbayan', 'San Isidro', 'San Miguel', 'Sevilla', 'Sierra Bullones', 'Sikatuna', 'Talibon', 'Trinidad', 'Tubigon', 'Ubay', 'Valencia'],
  'Bukidnon': ['Malaybalay', 'Valencia', 'Baungon', 'Cabanglasan', 'Damulog', 'Dangcagan', 'Don Carlos', 'Impasugong', 'Kadingilan', 'Kalilangan', 'Kibawe', 'Kitaotao', 'Lantapan', 'Libona', 'Malitbog', 'Manolo Fortich', 'Maramag', 'Pangantucan', 'Quezon', 'San Fernando', 'Sumilao', 'Talakag'],
  'Bulacan': ['Malolos', 'Meycauayan', 'San Jose del Monte', 'Angat', 'Balagtas', 'Baliuag', 'Bocaue', 'Bulakan', 'Bustos', 'Calumpit', 'Doña Remedios Trinidad', 'Guiguinto', 'Hagonoy', 'Marilao', 'Norzagaray', 'Obando', 'Pandi', 'Paombong', 'Plaridel', 'Pulilan', 'San Ildefonso', 'San Miguel', 'San Rafael', 'Santa Maria'],
  'Cagayan': ['Tuguegarao', 'Abulug', 'Alcala', 'Allacapan', 'Amulung', 'Aparri', 'Baggao', 'Ballesteros', 'Buguey', 'Calayan', 'Camalaniugan', 'Claveria', 'Enrile', 'Gattaran', 'Gonzaga', 'Iguig', 'Lal-lo', 'Lasam', 'Pamplona', 'Peñablanca', 'Piat', 'Rizal', 'Sanchez-Mira', 'Santa Ana', 'Santa Praxedes', 'Santa Teresita', 'Santo Niño', 'Solana', 'Tuao'],
  'Camarines Norte': ['Basud', 'Capalonga', 'Daet', 'Jose Panganiban', 'Labo', 'Mercedes', 'Paracale', 'San Lorenzo Ruiz', 'San Vicente', 'Santa Elena', 'Talisay', 'Vinzons'],
  'Camarines Sur': ['Iriga', 'Naga', 'Baao', 'Balatan', 'Bato', 'Bombon', 'Buhi', 'Bula', 'Cabusao', 'Calabanga', 'Camaligan', 'Canaman', 'Caramoan', 'Del Gallego', 'Gainza', 'Garchitorena', 'Goa', 'Lagonoy', 'Libmanan', 'Lupi', 'Magarao', 'Milaor', 'Minalabac', 'Nabua', 'Ocampo', 'Pamplona', 'Pasacao', 'Pili', 'Presentacion', 'Ragay', 'Sagñay', 'San Fernando', 'San Jose', 'Sipocot', 'Siruma', 'Tigaon', 'Tinambac'],
  'Camiguin': ['Mambajao', 'Catarman', 'Guinsiliban', 'Mahinog', 'Sagay'],
  'Capiz': ['Roxas City', 'Cuartero', 'Dao', 'Dumalag', 'Dumarao', 'Ivisan', 'Jamindan', 'Maayon', 'Mambusao', 'Panay', 'Panitan', 'Pilar', 'Pontevedra', 'President Roxas', 'Sapi-an', 'Sigma', 'Tapaz'],
  'Catanduanes': ['Virac', 'Bagamanoc', 'Baras', 'Bato', 'Caramoran', 'Gigmoto', 'Pandan', 'Panganiban', 'San Andres', 'San Miguel', 'Viga'],
  'Cavite': ['Bacoor', 'Cavite City', 'Dasmariñas', 'General Trias', 'Imus', 'Tagaytay', 'Trece Martires', 'Alfonso', 'Amadeo', 'Carmona', 'Gen. Aguinaldo', 'Gen. Emilio Aguinaldo', 'Indang', 'Kawit', 'Magallanes', 'Maragondon', 'Mendez', 'Naic', 'Noveleta', 'Rosario', 'Silang', 'Tanza', 'Ternate'],
  'Cebu': ['Cebu City', 'Mandaue', 'Lapu-Lapu', 'Bogo', 'Carcar', 'Danao', 'Naga', 'Talisay', 'Toledo', 'Alcantara', 'Alcoy', 'Alegria', 'Aloguinsan', 'Argao', 'Asturias', 'Badian', 'Balamban', 'Bantayan', 'Barili', 'Boljoon', 'Borbon', 'Carmen', 'Catmon', 'Compostela', 'Consolacion', 'Cordoba', 'Daanbantayan', 'Dalaguete', 'Dumanjug', 'Ginatilan', 'Liloan', 'Madridejos', 'Malabuyoc', 'Medellin', 'Minglanilla', 'Moalboal', 'Oslob', 'Pilar', 'Pinamungajan', 'Poro', 'Ronda', 'Samboan', 'San Fernando', 'San Francisco', 'San Remigio', 'Santa Fe', 'Santander', 'Sibonga', 'Sogod', 'Tabogon', 'Tabuelan', 'Tuburan', 'Tudela'],
  'Cotabato': ['Kidapawan', 'Alamada', 'Aleosan', 'Antipas', 'Arakan', 'Banisilan', 'Carmen', 'Kabacan', 'Libungan', 'M\'lang', 'Magpet', 'Makilala', 'Matalam', 'Midsayap', 'Pigkawayan', 'Pikit', 'President Roxas', 'Tulunan'],
  'Davao de Oro': ['Nabunturan', 'Compostela', 'Laak', 'Mabini', 'Maco', 'Maragusan', 'Mawab', 'Monkayo', 'Montevista', 'New Bataan', 'Pantukan'],
  'Davao del Norte': ['Tagum', 'Asuncion', 'Braulio E. Dujali', 'Carmen', 'Kapalong', 'New Corella', 'Panabo', 'Samal', 'San Isidro', 'Santo Tomas', 'Talaingod'],
  'Davao del Sur': ['Davao City', 'Digos', 'Bansalan', 'Hagonoy', 'Kiblawan', 'Magsaysay', 'Malalag', 'Matanao', 'Padada', 'Santa Cruz', 'Sulop'],
  'Davao Occidental': ['Malita', 'Don Marcelino', 'Jose Abad Santos', 'Santa Maria', 'Sarangani'],
  'Davao Oriental': ['Mati', 'Baganga', 'Banaybanay', 'Boston', 'Caraga', 'Cateel', 'Governor Generoso', 'Lupon', 'Manay', 'San Isidro', 'Tarragona'],
  'Dinagat Islands': ['San Jose', 'Basilisa', 'Cagdianao', 'Dinagat', 'Libjo', 'Loreto', 'Tubajon'],
  'Eastern Samar': ['Borongan', 'Arteche', 'Balangiga', 'Balangkayan', 'Can-avid', 'Dolores', 'General MacArthur', 'Giporlos', 'Guiuan', 'Hernani', 'Jipapad', 'Lawaan', 'Llorente', 'Maslog', 'Maydolong', 'Mercedes', 'Oras', 'Quinapondan', 'Salcedo', 'San Julian', 'San Policarpo', 'Sulat', 'Taft'],
  'Guimaras': ['Jordan', 'Buenavista', 'Nueva Valencia', 'San Lorenzo', 'Sibunag'],
  'Ifugao': ['Lagawe', 'Aguinaldo', 'Alfonso Lista', 'Asipulo', 'Banaue', 'Hingyon', 'Hungduan', 'Kiangan', 'Lamut', 'Mayoyao', 'Tinoc'],
  'Ilocos Norte': ['Laoag', 'Batac', 'Adams', 'Bacarra', 'Badoc', 'Bangui', 'Banna', 'Burgos', 'Carasi', 'Currimao', 'Dingras', 'Dumalneg', 'Marcos', 'Nueva Era', 'Pagudpud', 'Paoay', 'Pasuquin', 'Piddig', 'Pinili', 'San Nicolas', 'Sarrat', 'Solsona', 'Vintar'],
  'Ilocos Sur': ['Vigan', 'Candon', 'Alilem', 'Banayoyo', 'Bantay', 'Burgos', 'Cabugao', 'Caoayan', 'Cervantes', 'Galimuyod', 'Gregorio del Pilar', 'Lidlidda', 'Magsingal', 'Nagbukel', 'Narvacan', 'Quirino', 'Salcedo', 'San Emilio', 'San Esteban', 'San Ildefonso', 'San Juan', 'San Vicente', 'Santa', 'Santa Catalina', 'Santa Cruz', 'Santa Lucia', 'Santa Maria', 'Santiago', 'Santo Domingo', 'Sigay', 'Sinait', 'Sugpon', 'Suyo', 'Tagudin'],
  'Iloilo': ['Iloilo City', 'Passi', 'Ajuy', 'Alimodian', 'Anilao', 'Badiangan', 'Balasan', 'Banate', 'Barotac Nuevo', 'Barotac Viejo', 'Batad', 'Bingawan', 'Cabatuan', 'Calinog', 'Carles', 'Concepcion', 'Dingle', 'Dueñas', 'Dumangas', 'Estancia', 'Guimbal', 'Igbaras', 'Janiuay', 'Lambunao', 'Leganes', 'Lemery', 'Leon', 'Maasin', 'Miagao', 'Mina', 'New Lucena', 'Oton', 'Pavia', 'Pototan', 'San Dionisio', 'San Enrique', 'San Joaquin', 'San Miguel', 'San Rafael', 'Santa Barbara', 'Sara', 'Tigbauan', 'Tubungan', 'Zarraga'],
  'Isabela': ['Ilagan', 'Cauayan', 'Santiago', 'Alicia', 'Angadanan', 'Aurora', 'Benito Soliven', 'Burgos', 'Cabagan', 'Cabatuan', 'Cordon', 'Delfin Albano', 'Dinapigue', 'Divilacan', 'Echague', 'Gamu', 'Jones', 'Luna', 'Maconacon', 'Mallig', 'Naguilian', 'Palanan', 'Quezon', 'Quirino', 'Ramon', 'Reina Mercedes', 'Roxas', 'San Agustin', 'San Guillermo', 'San Isidro', 'San Manuel', 'San Mariano', 'San Mateo', 'San Pablo', 'Santa Maria', 'Santo Tomas', 'Tumauini'],
  'Kalinga': ['Tabuk', 'Balbalan', 'Lubuagan', 'Pasil', 'Pinukpuk', 'Rizal', 'Tanudan', 'Tinglayan'],
  'La Union': ['San Fernando', 'Agoo', 'Aringay', 'Bacnotan', 'Bagulin', 'Balaoan', 'Bangar', 'Bauang', 'Burgos', 'Caba', 'Luna', 'Naguilian', 'Pugo', 'Rosario', 'San Gabriel', 'San Juan', 'Santo Tomas', 'Santol', 'Sudipen', 'Tubao'],
  'Laguna': ['Calamba', 'San Pablo', 'Biñan', 'Cabuyao', 'Santa Rosa', 'Alaminos', 'Bay', 'Calauan', 'Cavinti', 'Famy', 'Kalayaan', 'Liliw', 'Los Baños', 'Luisiana', 'Lumban', 'Mabitac', 'Magdalena', 'Majayjay', 'Nagcarlan', 'Paete', 'Pagsanjan', 'Pakil', 'Pangil', 'Pila', 'Rizal', 'San Pedro', 'Santa Cruz', 'Santa Maria', 'Siniloan', 'Victoria'],
  'Lanao del Norte': ['Iligan', 'Bacolod', 'Baloi', 'Baroy', 'Kapatagan', 'Kauswagan', 'Kolambugan', 'Lala', 'Linamon', 'Magsaysay', 'Maigo', 'Matungao', 'Munai', 'Nunungan', 'Pantao Ragat', 'Pantar', 'Poona Piagapo', 'Salvador', 'Sapad', 'Sultan Naga Dimaporo', 'Tagoloan', 'Tangcal', 'Tubod'],
  'Lanao del Sur': ['Marawi', 'Bacolod-Kalawi', 'Balabagan', 'Balindong', 'Bayang', 'Binidayan', 'Buadiposo-Buntong', 'Bubong', 'Butig', 'Calanogas', 'Ditsaan-Ramain', 'Ganassi', 'Kapai', 'Kapatagan', 'Lumba-Bayabao', 'Lumbaca-Unayan', 'Lumbatan', 'Lumbayanague', 'Madalum', 'Madamba', 'Maguing', 'Malabang', 'Marantao', 'Marogong', 'Masiu', 'Mulondo', 'Pagayawan', 'Piagapo', 'Picong', 'Poona Bayabao', 'Pualas', 'Saguiaran', 'Sultan Dumalondong', 'Tagoloan II', 'Tamparan', 'Taraka', 'Tubaran', 'Tugaya', 'Wao'],
  'Leyte': ['Tacloban', 'Ormoc', 'Baybay', 'Abuyog', 'Alangalang', 'Albuera', 'Babatngon', 'Barugo', 'Bato', 'Burauen', 'Calubian', 'Capoocan', 'Carigara', 'Dagami', 'Dulag', 'Hilongos', 'Hindang', 'Inopacan', 'Isabel', 'Jaro', 'Javier', 'Julita', 'Kananga', 'La Paz', 'Leyte', 'MacArthur', 'Mahaplag', 'Matag-ob', 'Matalom', 'Mayorga', 'Merida', 'Palo', 'Palompon', 'Pastrana', 'San Isidro', 'San Miguel', 'Santa Fe', 'Tabango', 'Tabontabon', 'Tanauan', 'Tolosa', 'Tunga', 'Villaba'],
  'Maguindanao': ['Cotabato City', 'Ampatuan', 'Barira', 'Buldon', 'Buluan', 'Datu Abdullah Sangki', 'Datu Anggal Midtimbang', 'Datu Blah T. Sinsuat', 'Datu Hoffer Ampatuan', 'Datu Montawal', 'Datu Odin Sinsuat', 'Datu Paglas', 'Datu Piang', 'Datu Salibo', 'Datu Saudi-Ampatuan', 'Datu Unsay', 'Gen. Salipada K. Pendatun', 'Guindulungan', 'Kabuntalan', 'Mamasapano', 'Mangudadatu', 'Matanog', 'Northern Kabuntalan', 'Pagalungan', 'Paglat', 'Pandag', 'Parang', 'Rajah Buayan', 'Shariff Aguak', 'Shariff Saydona Mustapha', 'South Upi', 'Sultan Kudarat', 'Sultan Mastura', 'Sultan sa Barongis', 'Sultan Sumagka', 'Talayan', 'Talitay', 'Upi'],
  'Marinduque': ['Boac', 'Buenavista', 'Gasan', 'Mogpog', 'Santa Cruz', 'Torrijos'],
  'Masbate': ['Masbate City', 'Aroroy', 'Baleno', 'Balud', 'Batuan', 'Cataingan', 'Cawayan', 'Claveria', 'Dimasalang', 'Esperanza', 'Mandaon', 'Milagros', 'Mobo', 'Monreal', 'Palanas', 'Pio V. Corpuz', 'Placer', 'San Fernando', 'San Jacinto', 'San Pascual', 'Uson'],
  'Metro Manila': ['Caloocan', 'Las Piñas', 'Makati', 'Malabon', 'Mandaluyong', 'Manila', 'Marikina', 'Muntinlupa', 'Navotas', 'Parañaque', 'Pasay', 'Pasig', 'Quezon City', 'San Juan', 'Taguig', 'Valenzuela', 'Pateros'],
  'Misamis Occidental': ['Oroquieta', 'Ozamiz', 'Tangub', 'Aloran', 'Baliangao', 'Bonifacio', 'Calamba', 'Clarin', 'Concepcion', 'Don Victoriano Chiongbian', 'Jimenez', 'Lopez Jaena', 'Panaon', 'Plaridel', 'Sapang Dalaga', 'Sinacaban', 'Tudela'],
  'Misamis Oriental': ['Cagayan de Oro', 'Gingoog', 'Alubijid', 'Balingasag', 'Balingoan', 'Binuangan', 'Claveria', 'El Salvador', 'Gitagum', 'Initao', 'Jasaan', 'Kinoguitan', 'Lagonglong', 'Laguindingan', 'Libertad', 'Lugait', 'Magsaysay', 'Manticao', 'Medina', 'Naawan', 'Opol', 'Salay', 'Sugbongcogon', 'Tagoloan', 'Talisayan', 'Villanueva'],
  'Mountain Province': ['Bontoc', 'Barlig', 'Bauko', 'Besao', 'Natonin', 'Paracelis', 'Sabangan', 'Sadanga', 'Sagada', 'Tadian'],
  'Negros Occidental': ['Bacolod', 'Bago', 'Cadiz', 'Escalante', 'Himamaylan', 'Kabankalan', 'La Carlota', 'Sagay', 'San Carlos', 'Silay', 'Sipalay', 'Talisay', 'Victorias', 'Binalbagan', 'Calatrava', 'Candoni', 'Cauayan', 'Enrique B. Magalona', 'Hinigaran', 'Hinoba-an', 'Ilog', 'Isabela', 'La Castellana', 'Manapla', 'Moises Padilla', 'Murcia', 'Pontevedra', 'Pulupandan', 'Salvador Benedicto', 'San Enrique', 'Toboso', 'Valladolid'],
  'Negros Oriental': ['Dumaguete', 'Bais', 'Bayawan', 'Canlaon', 'Guihulngan', 'Tanjay', 'Amlan', 'Ayungon', 'Bacong', 'Basay', 'Bindoy', 'Dauin', 'Jimalalud', 'La Libertad', 'Mabinay', 'Manjuyod', 'Pamplona', 'San Jose', 'Santa Catalina', 'Siaton', 'Sibulan', 'Tayasan', 'Valencia', 'Vallehermoso', 'Zamboanguita'],
  'Northern Samar': ['Catarman', 'Allen', 'Biri', 'Bobon', 'Capul', 'Catubig', 'Gamay', 'Laoang', 'Lapinig', 'Las Navas', 'Lavezares', 'Lope de Vega', 'Mapanas', 'Mondragon', 'Palapag', 'Pambujan', 'Rosario', 'San Antonio', 'San Isidro', 'San Jose', 'San Roque', 'San Vicente', 'Silvino Lobos', 'Victoria'],
  'Nueva Ecija': ['Cabanatuan', 'Gapan', 'Palayan', 'San Jose', 'Science City of Muñoz', 'Aliaga', 'Bongabon', 'Cabiao', 'Carranglan', 'Cuyapo', 'Gabaldon', 'General Mamerto Natividad', 'General Tinio', 'Guimba', 'Jaen', 'Laur', 'Licab', 'Llanera', 'Lupao', 'Nampicuan', 'Pantabangan', 'Peñaranda', 'Quezon', 'Rizal', 'San Antonio', 'San Isidro', 'San Leonardo', 'Santa Rosa', 'Santo Domingo', 'Talavera', 'Talugtug', 'Zaragoza'],
  'Nueva Vizcaya': ['Bayombong', 'Alfonso Castañeda', 'Ambaguio', 'Aritao', 'Bagabag', 'Bambang', 'Bayombong', 'Diadi', 'Dupax del Norte', 'Dupax del Sur', 'Kasibu', 'Kayapa', 'Quezon', 'Santa Fe', 'Solano', 'Villaverde'],
  'Occidental Mindoro': ['San Jose', 'Abra de Ilog', 'Calintaan', 'Looc', 'Lubang', 'Magsaysay', 'Mamburao', 'Paluan', 'Rizal', 'Sablayan', 'Santa Cruz'],
  'Oriental Mindoro': ['Calapan', 'Baco', 'Bansud', 'Bongabong', 'Bulalacao', 'Gloria', 'Mansalay', 'Naujan', 'Pinamalayan', 'Pola', 'Puerto Galera', 'Roxas', 'San Teodoro', 'Socorro', 'Victoria'],
  'Palawan': ['Puerto Princesa', 'Aborlan', 'Agutaya', 'Araceli', 'Balabac', 'Bataraza', 'Brooke\'s Point', 'Busuanga', 'Cagayancillo', 'Coron', 'Culion', 'Cuyo', 'Dumaran', 'El Nido', 'Kalayaan', 'Linapacan', 'Magsaysay', 'Narra', 'Quezon', 'Rizal', 'Roxas', 'San Vicente', 'Sofronio Española', 'Taytay'],
  'Pampanga': ['Angeles', 'Mabalacat', 'San Fernando', 'Apalit', 'Arayat', 'Bacolor', 'Candaba', 'Floridablanca', 'Guagua', 'Lubao', 'Macabebe', 'Magalang', 'Masantol', 'Mexico', 'Minalin', 'Porac', 'San Luis', 'San Simon', 'Santa Ana', 'Santa Rita', 'Santo Tomas', 'Sasmuan'],
  'Pangasinan': ['Alaminos', 'Dagupan', 'San Carlos', 'Urdaneta', 'Agno', 'Aguilar', 'Alcala', 'Anda', 'Asingan', 'Balungao', 'Bani', 'Basista', 'Bautista', 'Bayambang', 'Binalonan', 'Binmaley', 'Bolinao', 'Bugallon', 'Burgos', 'Calasiao', 'Dasol', 'Infanta', 'Labrador', 'Laoac', 'Lingayen', 'Mabini', 'Malasiqui', 'Manaoag', 'Mangaldan', 'Mangatarem', 'Mapandan', 'Natividad', 'Pozorrubio', 'Rosales', 'San Fabian', 'San Jacinto', 'San Manuel', 'San Nicolas', 'San Quintin', 'Santa Barbara', 'Santa Maria', 'Santo Tomas', 'Sison', 'Sual', 'Tayug', 'Umingan', 'Urbiztondo', 'Villasis'],
  'Quezon': ['Lucena', 'Tayabas', 'Agdangan', 'Alabat', 'Atimonan', 'Buenavista', 'Burdeos', 'Calauag', 'Candelaria', 'Catanauan', 'Dolores', 'General Luna', 'General Nakar', 'Guinayangan', 'Gumaca', 'Infanta', 'Jomalig', 'Lopez', 'Lucban', 'Macalelon', 'Mauban', 'Mulanay', 'Padre Burgos', 'Pagbilao', 'Panukulan', 'Patnanungan', 'Perez', 'Pitogo', 'Plaridel', 'Polillo', 'Quezon', 'Real', 'Sampaloc', 'San Andres', 'San Antonio', 'San Francisco', 'San Narciso', 'Sariaya', 'Tagkawayan', 'Tiaong', 'Unisan'],
  'Quirino': ['Cabarroguis', 'Aglipay', 'Diffun', 'Maddela', 'Nagtipunan', 'Saguday'],
  'Rizal': ['Antipolo', 'Angono', 'Baras', 'Binangonan', 'Cainta', 'Cardona', 'Jalajala', 'Morong', 'Pililla', 'Rodriguez', 'San Mateo', 'Tanay', 'Taytay', 'Teresa'],
  'Romblon': ['Alcantara', 'Banton', 'Cajidiocan', 'Calatrava', 'Concepcion', 'Corcuera', 'Ferrol', 'Looc', 'Magdiwang', 'Odiongan', 'Romblon', 'San Agustin', 'San Andres', 'San Fernando', 'San Jose', 'Santa Fe', 'Santa Maria'],
  'Samar': ['Catbalogan', 'Calbayog', 'Almagro', 'Basey', 'Calbiga', 'Daram', 'Gandara', 'Hinabangan', 'Jiabong', 'Marabut', 'Matuguinao', 'Motiong', 'Pagsanghan', 'Paranas', 'Pinabacdao', 'San Jorge', 'San Jose de Buan', 'San Sebastian', 'Santa Margarita', 'Santa Rita', 'Santo Niño', 'Tagapul-an', 'Talalora', 'Tarangnan', 'Villareal', 'Zumarraga'],
  'Sarangani': ['Alabel', 'Glan', 'Kiamba', 'Maasim', 'Maitum', 'Malapatan', 'Malungon'],
  'Siquijor': ['Siquijor', 'Enrique Villanueva', 'Larena', 'Lazi', 'Maria', 'San Juan'],
  'Sorsogon': ['Sorsogon City', 'Barcelona', 'Bulan', 'Bulusan', 'Casiguran', 'Castilla', 'Donsol', 'Gubat', 'Irosin', 'Juban', 'Magallanes', 'Matnog', 'Pilar', 'Prieto Diaz', 'Santa Magdalena'],
  'South Cotabato': ['Koronadal', 'General Santos', 'Banga', 'Lake Sebu', 'Norala', 'Polomolok', 'Santo Niño', 'Surallah', 'T\'Boli', 'Tampakan', 'Tantangan', 'Tupi'],
  'Southern Leyte': ['Maasin', 'Anahawan', 'Bontoc', 'Hinunangan', 'Hinundayan', 'Libagon', 'Liloan', 'Limasawa', 'Macrohon', 'Malitbog', 'Padre Burgos', 'Pintuyan', 'Saint Bernard', 'San Francisco', 'San Juan', 'San Ricardo', 'Silago', 'Sogod', 'Tomas Oppus'],
  'Sultan Kudarat': ['Tacurong', 'Bagumbayan', 'Columbio', 'Esperanza', 'Isulan', 'Kalamansig', 'Lambayong', 'Lebak', 'Lutayan', 'Palimbang', 'President Quirino', 'Senator Ninoy Aquino'],
  'Sulu': ['Jolo', 'Hadji Panglima Tahil', 'Indanan', 'Kalingalan Caluang', 'Lugus', 'Luuk', 'Maimbung', 'Old Panamao', 'Omar', 'Pandami', 'Panglima Estino', 'Pangutaran', 'Parang', 'Pata', 'Patikul', 'Siasi', 'Talipao', 'Tapul', 'Tongkil'],
  'Surigao del Norte': ['Surigao City', 'Alegria', 'Bacuag', 'Burgos', 'Claver', 'Dapa', 'Del Carmen', 'General Luna', 'Gigaquit', 'Mainit', 'Malimono', 'Pilar', 'Placer', 'San Benito', 'San Francisco', 'San Isidro', 'Santa Monica', 'Sison', 'Socorro', 'Tagana-an', 'Tubod'],
  'Surigao del Sur': ['Tandag', 'Bislig', 'Barobo', 'Bayabas', 'Cagwait', 'Cantilan', 'Carmen', 'Carrascal', 'Cortes', 'Hinatuan', 'Lanuza', 'Lianga', 'Lingig', 'Madrid', 'Marihatag', 'San Agustin', 'San Miguel', 'Tagbina', 'Tago'],
  'Tarlac': ['Tarlac City', 'Anao', 'Bamban', 'Camiling', 'Capas', 'Concepcion', 'Gerona', 'La Paz', 'Mayantoc', 'Moncada', 'Paniqui', 'Pura', 'Ramos', 'San Clemente', 'San Jose', 'San Manuel', 'Santa Ignacia', 'Victoria'],
  'Tawi-Tawi': ['Bongao', 'Languyan', 'Mapun', 'Panglima Sugala', 'Sapa-Sapa', 'Sibutu', 'Simunul', 'Sitangkai', 'South Ubian', 'Tandubas', 'Turtle Islands'],
  'Zambales': ['Olongapo', 'Botolan', 'Cabangan', 'Candelaria', 'Castillejos', 'Iba', 'Masinloc', 'Palauig', 'San Antonio', 'San Felipe', 'San Marcelino', 'San Narciso', 'Santa Cruz', 'Subic'],
  'Zamboanga del Norte': ['Dapitan', 'Dipolog', 'Baliguian', 'Godod', 'Gutalac', 'Jose Dalman', 'Kalawit', 'Katipunan', 'La Libertad', 'Labason', 'Liloy', 'Manukan', 'Mutia', 'Piñan', 'Polanco', 'Pres. Manuel A. Roxas', 'Rizal', 'Salug', 'Sergio Osmeña Sr.', 'Siayan', 'Sibuco', 'Sibutad', 'Sindangan', 'Siocon', 'Sirawai', 'Tampilisan'],
  'Zamboanga del Sur': ['Pagadian', 'Zamboanga City', 'Aurora', 'Bayog', 'Dimataling', 'Dinas', 'Dumalinao', 'Dumingag', 'Guipos', 'Josefina', 'Kumalarang', 'Labangan', 'Lakewood', 'Lapuyan', 'Mahayag', 'Margosatubig', 'Midsalip', 'Molave', 'Pitogo', 'Ramon Magsaysay', 'San Miguel', 'San Pablo', 'Sominot', 'Tabina', 'Tambulig', 'Tigbao', 'Tukuran', 'Vincenzo A. Sagun'],
  'Zamboanga Sibugay': ['Ipil', 'Alicia', 'Buug', 'Diplahan', 'Imelda', 'Kabasalan', 'Mabuhay', 'Malangas', 'Naga', 'Olutanga', 'Payao', 'Roseller Lim', 'Siay', 'Talusan', 'Titay', 'Tungawan'],
};

// Get cities for selected province
const getCitiesForProvince = (province: string): string[] => {
  const cities = CITIES_BY_PROVINCE[province];
  // Return actual cities if available, otherwise return 'All' for provinces without specific cities
  return cities && cities.length > 0 ? cities : ['All'];
};

export default function AddSurveyScreen() {
  const router = useRouter();

  // Form State
  const [storeName, setStoreName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [currentSupplier, setCurrentSupplier] = useState('');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [address, setAddress] = useState(''); // Keep for backward compatibility
  const [addressLine1, setAddressLine1] = useState(''); // Street/Building
  const [addressLine2, setAddressLine2] = useState(''); // Barangay/Subdivision
  const [addressLine3, setAddressLine3] = useState(''); // Additional details
  const [city, setCity] = useState('');
  const [province, setProvince] = useState('');
  const [landmark, setLandmark] = useState('');
  const [remarks, setRemarks] = useState('');
  const [isPlatinum, setIsPlatinum] = useState(false);

  // Validation State
  const [errors, setErrors] = useState<{ [key: string]: string }>({});

  // Hardware State
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);

  // UI State
  const [loading, setLoading] = useState(false);
  const [provinceModalVisible, setProvinceModalVisible] = useState(false);
  const [cityModalVisible, setCityModalVisible] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  // Animation for GPS scanning
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Initialize offline sync service (SQLite) once
    offlineSyncService.initialize();
    requestPermissions();
    checkNetworkStatus();
    handleCaptureGPS();

    // Subscribe to network status changes
    const unsubscribe = NetInfo.addEventListener(state => {
      const offline = !state.isConnected || !state.isInternetReachable;
      setIsOffline(offline);
    });

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checkNetworkStatus = async () => {
    const netInfo = await NetInfo.fetch();
    const offline = !netInfo.isConnected || !netInfo.isInternetReachable;
    setIsOffline(offline);
  };

  useEffect(() => {
    if (locationLoading) {
      // Start pulse animation
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.2,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      ).start();

      // Start rotation animation
      Animated.loop(
        Animated.timing(rotateAnim, {
          toValue: 1,
          duration: 2000,
          useNativeDriver: true,
        })
      ).start();
    } else {
      pulseAnim.setValue(1);
      rotateAnim.setValue(0);
    }
  }, [locationLoading, pulseAnim, rotateAnim]);

  const spin = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const requestPermissions = async () => {
    const { status: locationStatus } = await Location.requestForegroundPermissionsAsync();
    if (locationStatus !== 'granted') {
      Alert.alert('Permission Denied', 'Location permission is required to capture GPS coordinates.');
    }

    const { status: cameraStatus } = await ImagePicker.requestCameraPermissionsAsync();
    if (cameraStatus !== 'granted') {
      Alert.alert('Permission Denied', 'Camera permission is required to take store photos.');
    }
  };

  const handleCaptureGPS = async () => {
    setLocationLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Location access is required.');
        setLocationLoading(false);
        return;
      }

      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      setLocation(currentLocation);
      Alert.alert('Success', 'GPS coordinates captured successfully!');
    } catch (error: any) {
      console.error('GPS Error:', error);
      Alert.alert('Error', 'Failed to capture GPS location. Please try again.');
    } finally {
      setLocationLoading(false);
    }
  };

  const handleTakePhoto = async () => {
    try {
      // Request camera permission
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Permission Denied',
          'Camera access is required to take store photos. Please enable camera permissions in your device settings.',
          [{ text: 'OK' }]
        );
        return;
      }

      // Launch camera
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: false,
        quality: 0.7,
        base64: false,
        mediaTypes: 'images',
      });

      // Check if photo was taken
      if (result.canceled) {
        console.log('Photo capture was canceled by user');
        return;
      }

      if (!result.assets || result.assets.length === 0) {
        throw new Error('No image data received from camera');
      }

      const uri = result.assets[0].uri;
      console.log('Photo captured successfully:', uri);

      setImageUri(uri);

      // Convert to base64 for upload
      try {
        const base64 = await FileSystem.readAsStringAsync(uri, {
          encoding: 'base64',
        });
        setImageBase64(base64);
        console.log('Base64 conversion successful');

        // Clear error if photo was previously missing
        if (errors.photo) {
          setErrors({ ...errors, photo: '' });
        }

        Alert.alert('Success', 'Store photo captured successfully!');
      } catch (base64Error) {
        console.error('Base64 conversion error:', base64Error);
        // Still keep the URI even if base64 fails
        Alert.alert(
          'Warning',
          'Photo captured but conversion failed. You may need to retake the photo.',
          [{ text: 'OK' }]
        );
      }
    } catch (error: any) {
      console.error('Camera Error:', error);
      Alert.alert(
        'Camera Error',
        `Failed to capture photo: ${error.message || 'Unknown error'}. Please try again.`,
        [{ text: 'OK' }]
      );
    }
  };

  const handleRetakePhoto = () => {
    setImageUri(null);
    setImageBase64(null);
    handleTakePhoto();
  };

  const validatePhoneNumber = (phone: string): boolean => {
    if (!phone.trim()) return true; // Optional field
    const phoneRegex = /^09\d{9}$/;
    return phoneRegex.test(phone);
  };

  const validateForm = (): boolean => {
    const newErrors: { [key: string]: string } = {};

    // Required fields validation
    if (!storeName.trim()) {
      newErrors.storeName = 'Store name is required';
    }

    if (!addressLine1.trim()) {
      newErrors.addressLine1 = 'Address Line 1 (Street/Building) is required';
    }

    if (!addressLine2.trim()) {
      newErrors.addressLine2 = 'Address Line 2 (Barangay) is required';
    }

    if (!city.trim()) {
      newErrors.city = 'City is required';
    }

    if (!province.trim()) {
      newErrors.province = 'Province is required';
    }

    if (!contactNumber.trim()) {
      newErrors.contactNumber = 'Contact number is required';
    } else if (!validatePhoneNumber(contactNumber)) {
      newErrors.contactNumber = 'Invalid phone format (use 09XXXXXXXXX or +639XXXXXXXXX)';
    }

    if (!location) {
      newErrors.location = 'GPS coordinates are required';
    }

    if (!imageUri) {
      newErrors.photo = 'Store photo is required';
    }

    setErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      const errorMessages = Object.values(newErrors).join('\n');
      Alert.alert('Validation Error', errorMessages);
      return false;
    }

    return true;
  };

  const getPHTimestamp = (): string => {
    const now = new Date();
    const ph = now.toLocaleString('en-US', {
      timeZone: 'Asia/Manila',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hour12: false,
    });
    const [datePart, timePart] = ph.split(', ');
    const [month, day, year] = datePart.split('/');
    const ms = String(now.getMilliseconds()).padStart(3, '0');
    return `${year}-${month}-${day}T${timePart}.${ms}+08:00`;
  };

  const handleSubmit = async () => {
    Keyboard.dismiss();

    if (!validateForm()) return;

    setLoading(true);
    let submitSucceeded = false;

    try {
      const netInfo = await NetInfo.fetch();
      const isOnline = netInfo.isConnected && netInfo.isInternetReachable;

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        Alert.alert('Error', 'You must be logged in to submit surveys.');
        setLoading(false);
        return;
      }

      // Get user info for surveyor details
      let userData: { id: number; name: string } | null = null;

      if (isOnline) {
        // Fetch from Supabase when online
        const { data } = await supabase
          .from('users')
          .select('id, name')
          .ilike('email', session.user.email ?? '')
          .single();

        userData = data;

        // Cache user info for offline use
        if (userData) {
          await AsyncStorage.setItem('cached_user_info', JSON.stringify(userData));
        }
      } else {
        // Load from cache when offline
        const cachedData = await AsyncStorage.getItem('cached_user_info');
        if (cachedData) {
          userData = JSON.parse(cachedData);
        }
      }

      if (!userData) {
        Alert.alert(
          'Error',
          isOnline
            ? 'Failed to fetch user information.'
            : 'No cached user information. Please connect to internet at least once.'
        );
        setLoading(false);
        return;
      }

      // Combine address lines for backward compatibility
      const fullAddress = `${addressLine1.trim()}${addressLine2.trim() ? ', ' + addressLine2.trim() : ''}${addressLine3.trim() ? ', ' + addressLine3.trim() : ''}`

      const payload = {
        store_name: storeName.trim(),
        owner_name: ownerName.trim() || null,
        contact_number: contactNumber.trim(),
        contact_person: contactPerson.trim() || null,
        current_supplier: currentSupplier.trim() || null,
        address: fullAddress,
        address_line1: addressLine1.trim(),
        address_line2: addressLine2.trim(),
        address_line3: addressLine3.trim() || null,
        city: city.trim(),
        province: province.trim(),
        landmark: landmark.trim() || null,
        remarks: remarks.trim() || null,
        gps_latitude: location!.coords.latitude,
        gps_longitude: location!.coords.longitude,
        is_platinum_client: isPlatinum,
        surveyor_id: userData.id,
        surveyor_name: userData.name,
        captured_at: getPHTimestamp(),
        updated_at: getPHTimestamp(),
        customer_status: 'PROSPECT',
        assigned_to_id: userData.id,
        assigned_to_name: userData.name,
        assigned_at: getPHTimestamp(),
      };

      if (isOnline) {
        let photoUrl: string | undefined;

        if (imageBase64) {
          const fileName = `${session.user.id}/${Date.now()}.jpg`;
          const { error: uploadError } = await supabase.storage
            .from('survey-photos')
            .upload(fileName, decode(imageBase64), {
              contentType: 'image/jpeg',
            });

          if (uploadError) {
            console.error('Photo upload error:', uploadError);
            Alert.alert('Warning', 'Photo upload failed, but survey will be saved without photo.');
          } else {
            const { data: urlData } = supabase.storage.from('survey-photos').getPublicUrl(fileName);
            photoUrl = urlData.publicUrl;
          }
        }

        // Add photo URL to payload if uploaded
        const surveyPayload = {
          ...payload,
          store_photo_url: photoUrl || null,
        };

        // Insert survey
        const { error: insertError } = await supabase
          .from('surveys')
          .insert([surveyPayload]);

        if (insertError) {
          throw insertError;
        }

        submitSucceeded = true;
        Alert.alert('Success', 'Survey submitted successfully! Admin will review it.', [
          {
            text: 'OK',
            onPress: () => router.back(),
          },
        ]);
      } else {
        // Queue survey to SQLite for later sync
        try {
          await offlineSyncService.queueSurvey({
            timestamp: Date.now(),
            surveyor_id: userData.id,
            surveyor_name: userData.name,
            store_name: payload.store_name,
            owner_name: payload.owner_name,
            address: payload.address,
            address_line1: payload.address_line1,
            address_line2: payload.address_line2,
            address_line3: payload.address_line3,
            city: payload.city,
            province: payload.province,
            landmark: payload.landmark,
            gps_latitude: payload.gps_latitude,
            gps_longitude: payload.gps_longitude,
            contact_person: payload.contact_person,
            contact_number: payload.contact_number,
            current_supplier: payload.current_supplier,
            remarks: payload.remarks,
            is_platinum_client: payload.is_platinum_client,
            store_photo_base64: imageBase64 || null,
            customer_status: 'PROSPECT',
            assigned_to_id: userData.id,
            assigned_to_name: userData.name,
          });

          submitSucceeded = true;
          Alert.alert(
            'Saved Offline',
            'Survey stored locally and will auto-sync when you regain internet.',
            [{ text: 'OK', onPress: () => router.back() }]
          );
        } catch (queueError: any) {
          console.error('Offline queue error:', queueError);
          Alert.alert(
            'Offline Error',
            queueError?.message || 'Failed to save offline. Please try again.'
          );
        }
      }
    } catch (error: any) {
      console.error('Submission Error:', error);
      Alert.alert('Error', error.message || 'Failed to submit survey. Please try again.');
    } finally {
      if (!submitSucceeded) {
        setLoading(false);
      }
    }
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.container}>
        <LinearGradient
          colors={[THEME.gradientStart, THEME.gradientMiddle, THEME.gradientEnd]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.header}
        >
          <XStack alignItems="center" gap="$3" paddingTop={50} paddingHorizontal={20}>
            <TouchableOpacity onPress={() => router.back()}>
              <ArrowLeft size={24} color="white" />
            </TouchableOpacity>
            <YStack flex={1}>
              <Text color="white" fontSize="$6" fontWeight="700">
                New Survey
              </Text>
              <Text color="white" fontSize="$2" style={{ opacity: 0.9 }}>
                Capture store information
              </Text>
            </YStack>
          </XStack>
        </LinearGradient>

        {/* Offline Warning Banner */}
        {isOffline && (
          <View style={styles.offlineBanner}>
            <XStack alignItems="center" gap="$3" paddingHorizontal="$4" paddingVertical="$3">
              <WifiOff size={24} color="#f59e0b" />
              <YStack flex={1}>
                <Text fontSize="$3" fontWeight="700" color="#92400e">
                  You are offline
                </Text>
                <Text fontSize="$2" color="#92400e">
                  Survey will be saved locally and synced when online
                </Text>
              </YStack>
            </XStack>
          </View>
        )}

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Store Information Card */}
            <YStack backgroundColor="white" borderRadius="$6" padding="$4" gap="$4" marginBottom="$4">
              <XStack alignItems="center" gap="$2">
                <Store size={18} color={THEME.primary} />
                <Text fontSize="$5" fontWeight="700" color={THEME.primaryDark}>
                  Store Information
                </Text>
              </XStack>

              {/* Store Name */}
              <YStack gap="$2">
                <Text fontSize="$3" fontWeight="600" color="$gray11">
                  Store Name *
                </Text>
                <Input
                  placeholder="Store name"
                  value={storeName}
                  onChangeText={(text) => {
                    setStoreName(text);
                    if (errors.storeName) {
                      setErrors({ ...errors, storeName: '' });
                    }
                  }}
                  size="$6"
                  fontSize="$6"
                  height={60}
                  borderColor={errors.storeName ? '#ef4444' : THEME.primary}
                  borderWidth={errors.storeName ? 2 : 1}
                  focusStyle={{ borderColor: errors.storeName ? '#ef4444' : THEME.primary, borderWidth: 2 }}
                  backgroundColor={errors.storeName ? '#fef2f2' : 'white'}
                />
                {errors.storeName && (
                  <Text fontSize="$3" color="#ef4444" marginTop="$1">
                    {errors.storeName}
                  </Text>
                )}
              </YStack>

              {/* Owner Name */}
              <YStack gap="$2">
                <Text fontSize="$3" fontWeight="600" color="$gray11">
                  Owner Name
                </Text>
                <Input
                  placeholder="Owner name"
                  value={ownerName}
                  onChangeText={setOwnerName}
                  size="$6"
                  fontSize="$6"
                  height={60}
                  borderColor="$gray5"
                  focusStyle={{ borderColor: THEME.primary, borderWidth: 2 }}
                />
              </YStack>

              {/* Contact Number */}
              <YStack gap="$2">
                <Text fontSize="$3" fontWeight="600" color="$gray11">
                  Contact Number *
                </Text>
                <Input
                  placeholder="09XXXXXXXXX"
                  value={contactNumber}
                  onChangeText={(text) => {
                    const digits = text.replace(/\D/g, '').slice(0, 11);
                    setContactNumber(digits);
                    if (errors.contactNumber) {
                      setErrors({ ...errors, contactNumber: '' });
                    }
                  }}
                  keyboardType="phone-pad"
                  maxLength={11}
                  size="$6"
                  fontSize="$6"
                  height={60}
                  borderColor={errors.contactNumber ? '#ef4444' : '$gray5'}
                  borderWidth={errors.contactNumber ? 2 : 1}
                  focusStyle={{ borderColor: errors.contactNumber ? '#ef4444' : THEME.primary, borderWidth: 2 }}
                  backgroundColor={errors.contactNumber ? '#fef2f2' : 'white'}
                />
                {errors.contactNumber && (
                  <Text fontSize="$3" color="#ef4444" marginTop="$1">
                    {errors.contactNumber}
                  </Text>
                )}
              </YStack>

              {/* Contact Person */}
              <YStack gap="$2">
                <Text fontSize="$3" fontWeight="600" color="$gray11">
                  Contact Person
                </Text>
                <Input
                  placeholder="Contact person"
                  value={contactPerson}
                  onChangeText={setContactPerson}
                  size="$6"
                  fontSize="$6"
                  height={60}
                  borderColor="$gray5"
                  focusStyle={{ borderColor: THEME.primary, borderWidth: 2 }}
                />
              </YStack>

              {/* Current Supplier */}
              <YStack gap="$2">
                <Text fontSize="$3" fontWeight="600" color="$gray11">
                  Current Supplier
                </Text>
                <Input
                  placeholder="Supplier"
                  value={currentSupplier}
                  onChangeText={setCurrentSupplier}
                  size="$6"
                  fontSize="$6"
                  height={60}
                  borderColor="$gray5"
                  focusStyle={{ borderColor: THEME.primary, borderWidth: 2 }}
                />
              </YStack>

              {/* Platinum Client Choice */}
              <YStack gap="$2">
                <Text fontSize="$3" fontWeight="600" color="$gray11">
                  Platinum Client *
                </Text>
                <XStack gap="$3">
                  <TouchableOpacity
                    onPress={() => setIsPlatinum(true)}
                    style={[
                      styles.choiceButton,
                      isPlatinum && styles.choiceButtonSelected,
                    ]}
                  >
                    <Text
                      fontSize="$6"
                      fontWeight="800"
                      color={isPlatinum ? 'white' : '$gray11'}
                    >
                      YES
                    </Text>
                    {isPlatinum && (
                      <CheckCircle2 size={20} color="white" />
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setIsPlatinum(false)}
                    style={[
                      styles.choiceButton,
                      !isPlatinum && styles.choiceButtonSelected,
                    ]}
                  >
                    <Text
                      fontSize="$6"
                      fontWeight="800"
                      color={!isPlatinum ? 'white' : '$gray11'}
                    >
                      NO
                    </Text>
                    {!isPlatinum && (
                      <CheckCircle2 size={20} color="white" />
                    )}
                  </TouchableOpacity>
                </XStack>
                <Text fontSize="$2" color="$gray10">
                  Select if this is a high-priority account
                </Text>
              </YStack>
            </YStack>

            {/* Location Information Card */}
            <YStack backgroundColor="white" borderRadius="$6" padding="$4" gap="$4" marginBottom="$4">
              <XStack alignItems="center" gap="$2">
                <MapPinned size={18} color={THEME.primary} />
                <Text fontSize="$5" fontWeight="700" color={THEME.primaryDark}>
                  Location Details
                </Text>
              </XStack>

              {/* Address Line 1 (Street/Building) */}
              <YStack gap="$2">
                <Text fontSize="$3" fontWeight="600" color="$gray11">
                  Address Line 1 (Street/Building) *
                </Text>
                <Input
                  placeholder="Street address"
                  value={addressLine1}
                  onChangeText={(text) => {
                    setAddressLine1(text);
                    if (errors.addressLine1) {
                      setErrors({ ...errors, addressLine1: '' });
                    }
                  }}
                  size="$6"
                  fontSize="$6"
                  height={60}
                  borderColor={errors.addressLine1 ? '#ef4444' : '$gray5'}
                  borderWidth={errors.addressLine1 ? 2 : 1}
                  focusStyle={{ borderColor: errors.addressLine1 ? '#ef4444' : THEME.primary, borderWidth: 2 }}
                  backgroundColor={errors.addressLine1 ? '#fef2f2' : 'white'}
                />
                {errors.addressLine1 && (
                  <Text fontSize="$3" color="#ef4444" marginTop="$1">
                    {errors.addressLine1}
                  </Text>
                )}
              </YStack>

              {/* Address Line 2 (Barangay/Subdivision) */}
              <YStack gap="$2">
                <Text fontSize="$3" fontWeight="600" color="$gray11">
                  Address Line 2 (Barangay/Subdivision) *
                </Text>
                <Input
                  placeholder="Barangay/Subdivision"
                  value={addressLine2}
                  onChangeText={(text) => {
                    setAddressLine2(text);
                    if (errors.addressLine2) {
                      setErrors({ ...errors, addressLine2: '' });
                    }
                  }}
                  size="$6"
                  fontSize="$6"
                  height={60}
                  borderColor={errors.addressLine2 ? '#ef4444' : '$gray5'}
                  borderWidth={errors.addressLine2 ? 2 : 1}
                  focusStyle={{ borderColor: errors.addressLine2 ? '#ef4444' : THEME.primary, borderWidth: 2 }}
                  backgroundColor={errors.addressLine2 ? '#fef2f2' : 'white'}
                />
                {errors.addressLine2 && (
                  <Text fontSize="$3" color="#ef4444" marginTop="$1">
                    {errors.addressLine2}
                  </Text>
                )}
              </YStack>

              {/* Address Line 3 (Additional Details) - Optional */}
              <YStack gap="$2">
                <Text fontSize="$3" fontWeight="600" color="$gray11">
                  Address Line 3 (Additional Details)
                </Text>
                <Input
                  placeholder="Nearby landmarks"
                  value={addressLine3}
                  onChangeText={setAddressLine3}
                  size="$6"
                  fontSize="$6"
                  height={60}
                  borderColor="$gray5"
                  focusStyle={{ borderColor: THEME.primary, borderWidth: 2 }}
                />
                <Text fontSize="$2" color="$gray10">
                  Optional: Add nearby landmarks or additional details
                </Text>
              </YStack>

              {/* Province & City */}
              <YStack gap="$2">
                <Text fontSize="$3" fontWeight="600" color="$gray11">
                  Province *
                </Text>
                <TouchableOpacity
                  onPress={() => setProvinceModalVisible(true)}
                  style={[
                    styles.pickerContainer,
                    errors.province && styles.pickerError,
                  ]}
                >
                  <Text fontSize="$4" color={province ? '$gray12' : '$gray9'} paddingHorizontal="$4">
                    {province || 'Select province'}
                  </Text>
                </TouchableOpacity>
                {errors.province && (
                  <Text fontSize="$3" color="#ef4444" marginTop="$1">
                    {errors.province}
                  </Text>
                )}
              </YStack>

              <YStack gap="$2">
                <Text fontSize="$3" fontWeight="600" color="$gray11">
                  City *
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    if (province) {
                      setCityModalVisible(true);
                    }
                  }}
                  style={[
                    styles.pickerContainer,
                    errors.city && styles.pickerError,
                    !province && styles.pickerDisabled,
                  ]}
                >
                  <Text fontSize="$4" color={city ? '$gray12' : '$gray9'} paddingHorizontal="$4">
                    {!province ? 'Select province first' : (city || 'Select city')}
                  </Text>
                </TouchableOpacity>
                {!province && (
                  <Text fontSize="$2" color="$gray9" marginTop="$1">
                    Please select a province first
                  </Text>
                )}
                {errors.city && (
                  <Text fontSize="$3" color="#ef4444" marginTop="$1">
                    {errors.city}
                  </Text>
                )}
              </YStack>

              {/* Landmark */}
              <YStack gap="$2">
                <Text fontSize="$3" fontWeight="600" color="$gray11">
                  Nearby Landmark
                </Text>
                <Input
                  placeholder="Landmark"
                  value={landmark}
                  onChangeText={setLandmark}
                  size="$6"
                  fontSize="$6"
                  height={60}
                  borderColor="$gray5"
                  focusStyle={{ borderColor: THEME.primary, borderWidth: 2 }}
                />
              </YStack>

              {/* Remarks */}
              <YStack gap="$2">
                <Text fontSize="$3" fontWeight="600" color="$gray11">
                  Remarks / Notes
                </Text>
                <Input
                  placeholder="Notes"
                  value={remarks}
                  onChangeText={setRemarks}
                  size="$6"
                  fontSize="$6"
                  height={100}
                  multiline
                  numberOfLines={4}
                  borderColor="$gray5"
                  focusStyle={{ borderColor: THEME.primary, borderWidth: 2 }}
                />
              </YStack>
            </YStack>

            {/* GPS Capture Card */}
            <YStack backgroundColor="white" borderRadius="$6" padding="$4" gap="$3" marginBottom="$4">
              <XStack alignItems="center" gap="$2">
                <MapPin size={18} color={THEME.primary} />
                <Text fontSize="$5" fontWeight="700" color={THEME.primaryDark}>
                  GPS Location *
                </Text>
              </XStack>

              {errors.location && !location && (
                <Text fontSize="$3" color="#ef4444" marginTop="$1" marginBottom="$2">
                  {errors.location}
                </Text>
              )}

              <TouchableOpacity
                style={[
                  styles.gpsButton,
                  location && styles.gpsButtonSuccess,
                  locationLoading && styles.gpsButtonLoading,
                  errors.location && !location && styles.gpsButtonError,
                ]}
                onPress={() => {
                  if (errors.location) {
                    setErrors({ ...errors, location: '' });
                  }
                  handleCaptureGPS();
                }}
                disabled={locationLoading}
              >
                {locationLoading ? (
                  <YStack alignItems="center" gap="$3">
                    <Animated.View
                      style={{
                        transform: [{ scale: pulseAnim }, { rotate: spin }],
                      }}
                    >
                      <MapPin size={48} color={THEME.primary} />
                    </Animated.View>
                    <Text fontSize="$5" fontWeight="600" color={THEME.primary}>
                      Scanning for GPS...
                    </Text>
                    <Text fontSize="$3" color="$gray10" textAlign="center">
                      Please wait while we locate your position
                    </Text>
                  </YStack>
                ) : location ? (
                  <YStack alignItems="center" gap="$2">
                    <CheckCircle2 size={48} color="#10B981" />
                    <Text fontSize="$5" fontWeight="700" color="#10B981">
                      Location Captured
                    </Text>
                    <Text fontSize="$3" color="$gray10">
                      {location.coords.latitude.toFixed(6)}, {location.coords.longitude.toFixed(6)}
                    </Text>
                    <Text fontSize="$2" color="$gray9">
                      Tap to recapture
                    </Text>
                  </YStack>
                ) : (
                  <YStack alignItems="center" gap="$2">
                    <MapPin size={48} color="$gray9" />
                    <Text fontSize="$5" fontWeight="600" color="$gray11">
                      Capture GPS Location
                    </Text>
                    <Text fontSize="$3" color="$gray9" textAlign="center">
                      Tap to get your current coordinates
                    </Text>
                  </YStack>
                )}
              </TouchableOpacity>
            </YStack>

            {/* Photo Capture Card */}
            <YStack backgroundColor="white" borderRadius="$6" padding="$4" gap="$3" marginBottom="$4">
              <XStack alignItems="center" gap="$2" justifyContent="space-between">
                <XStack alignItems="center" gap="$2">
                  <Camera size={18} color={THEME.primary} />
                  <Text fontSize="$5" fontWeight="700" color={THEME.primaryDark}>
                    Store Photo *
                  </Text>
                </XStack>
                <YStack backgroundColor="#fef3c7" paddingHorizontal="$3" paddingVertical="$2" borderRadius="$2">
                  <Text fontSize="$2" fontWeight="600" color="#92400e">
                    Camera Only
                  </Text>
                </YStack>
              </XStack>

              {errors.photo && !imageUri && (
                <Text fontSize="$3" color="#ef4444" marginTop="$1" marginBottom="$2">
                  {errors.photo}
                </Text>
              )}

              <TouchableOpacity
                style={[
                  styles.photoButton,
                  imageUri && styles.photoButtonSuccess,
                  errors.photo && !imageUri && styles.photoButtonError,
                ]}
                onPress={() => {
                  if (errors.photo) {
                    setErrors({ ...errors, photo: '' });
                  }
                  if (imageUri) {
                    handleRetakePhoto();
                  } else {
                    handleTakePhoto();
                  }
                }}
              >
                {imageUri ? (
                  <View style={styles.photoPreview}>
                    <Image source={{ uri: imageUri }} style={styles.photoImage} />
                    <View style={styles.photoOverlay}>
                      <Camera size={32} color="white" />
                      <Text fontSize="$4" fontWeight="600" color="white">
                        Tap to Retake
                      </Text>
                    </View>
                  </View>
                ) : (
                  <YStack alignItems="center" gap="$2" padding="$6">
                    <Camera size={64} color="$gray9" />
                    <Text fontSize="$5" fontWeight="600" color="$gray11">
                      Take Store Photo
                    </Text>
                    <Text fontSize="$3" color="$gray9">
                      Capture the storefront
                    </Text>
                  </YStack>
                )}
              </TouchableOpacity>
            </YStack>

            {/* Submit Button */}
            <TouchableOpacity
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.8}
              style={[
                styles.submitButton,
                loading && styles.submitButtonDisabled,
              ]}
            >
              <LinearGradient
                colors={loading ? ['#9ca3af', '#9ca3af'] : [THEME.primary, '#4a9067']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.submitGradient}
              >
                {loading ? (
                  <XStack gap="$3" alignItems="center">
                    <ActivityIndicator size="small" color="white" />
                    <Text color="white" fontSize="$5" fontWeight="700">
                      Submitting Survey...
                    </Text>
                  </XStack>
                ) : (
                  <XStack alignItems="center" gap="$2">
                    <CheckCircle2 size={24} color="white" />
                    <Text color="white" fontSize="$5" fontWeight="800">
                      Submit Survey
                    </Text>
                  </XStack>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>

        {/* Province Selection Modal */}
        <Modal
          visible={provinceModalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setProvinceModalVisible(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <Text fontSize="$6" fontWeight="700" color={THEME.primaryDark}>
                  Select Province
                </Text>
                <TouchableOpacity onPress={() => setProvinceModalVisible(false)}>
                  <Text fontSize="$5" color={THEME.primary} fontWeight="600">
                    Close
                  </Text>
                </TouchableOpacity>
              </View>
              <FlatList
                data={PROVINCES}
                keyExtractor={(item) => item}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={[
                      styles.modalItem,
                      province === item && styles.modalItemSelected,
                    ]}
                    onPress={() => {
                      setProvince(item);
                      setCity(''); // Reset city when province changes
                      if (errors.province) {
                        setErrors({ ...errors, province: '' });
                      }
                      setProvinceModalVisible(false);
                    }}
                  >
                    <Text
                      fontSize="$4"
                      color={province === item ? THEME.primary : '$gray12'}
                      fontWeight={province === item ? '600' : '400'}
                    >
                      {item}
                    </Text>
                    {province === item && (
                      <CheckCircle2 size={20} color={THEME.primary} />
                    )}
                  </TouchableOpacity>
                )}
              />
            </View>
          </View>
        </Modal>

        {/* City Selection Modal */}
        <Modal
          visible={cityModalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setCityModalVisible(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <Text fontSize="$6" fontWeight="700" color={THEME.primaryDark}>
                  Select City
                </Text>
                <TouchableOpacity onPress={() => setCityModalVisible(false)}>
                  <Text fontSize="$5" color={THEME.primary} fontWeight="600">
                    Close
                  </Text>
                </TouchableOpacity>
              </View>
              <FlatList
                data={getCitiesForProvince(province)}
                keyExtractor={(item) => item}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={[
                      styles.modalItem,
                      city === item && styles.modalItemSelected,
                    ]}
                    onPress={() => {
                      setCity(item);
                      if (errors.city) {
                        setErrors({ ...errors, city: '' });
                      }
                      setCityModalVisible(false);
                    }}
                  >
                    <Text
                      fontSize="$4"
                      color={city === item ? THEME.primary : '$gray12'}
                      fontWeight={city === item ? '600' : '400'}
                    >
                      {item}
                    </Text>
                    {city === item && (
                      <CheckCircle2 size={20} color={THEME.primary} />
                    )}
                  </TouchableOpacity>
                )}
              />
            </View>
          </View>
        </Modal>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    paddingBottom: 16,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
  },
  gpsButton: {
    backgroundColor: '#f8f9fa',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#e9ecef',
    borderStyle: 'dashed',
    padding: 32,
    minHeight: 200,
    justifyContent: 'center',
    alignItems: 'center',
  },
  gpsButtonSuccess: {
    backgroundColor: '#f0fdf4',
    borderColor: '#86efac',
    borderStyle: 'solid',
  },
  gpsButtonLoading: {
    backgroundColor: '#fefce8',
    borderColor: '#fde047',
    borderStyle: 'solid',
  },
  gpsButtonError: {
    backgroundColor: '#fef2f2',
    borderColor: '#ef4444',
    borderStyle: 'solid',
  },
  photoButton: {
    backgroundColor: '#f8f9fa',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#e9ecef',
    borderStyle: 'dashed',
    overflow: 'hidden',
    minHeight: 250,
  },
  photoButtonSuccess: {
    borderStyle: 'solid',
    borderColor: '#58a375',
  },
  photoButtonError: {
    backgroundColor: '#fef2f2',
    borderColor: '#ef4444',
    borderStyle: 'solid',
  },
  photoPreview: {
    position: 'relative',
    width: '100%',
    height: 250,
  },
  photoImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  photoOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitButton: {
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 24,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitGradient: {
    paddingVertical: 20,
    paddingHorizontal: 32,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 64,
  },
  pickerContainer: {
    borderWidth: 1,
    borderColor: '#e9ecef',
    borderRadius: 12,
    backgroundColor: 'white',
    overflow: 'hidden',
    height: 60,
    justifyContent: 'center',
  },
  pickerError: {
    borderColor: '#ef4444',
    borderWidth: 2,
    backgroundColor: '#fef2f2',
  },
  pickerDisabled: {
    backgroundColor: '#f8f9fa',
    opacity: 0.6,
  },
  picker: {
    height: 60,
    width: '100%',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: 'white',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '70%',
    paddingBottom: 40,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
  },
  modalItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f3f5',
  },
  modalItemSelected: {
    backgroundColor: '#f0fdf4',
  },
  choiceButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 20,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#e9ecef',
    backgroundColor: 'white',
  },
  choiceButtonSelected: {
    backgroundColor: '#58a375',
    borderColor: '#58a375',
  },
  offlineBanner: {
    backgroundColor: '#fef3c7',
    borderBottomWidth: 1,
    borderBottomColor: '#fde047',
  },
});
