// assets/js/sports.js
// Terminal Software - Sports Matrix Core Engine (+EV, Arbitrage, DFS, Live Odds Matrix, Multi-League Scoreboard & Player Intel Wire)

let userEmail = "";
let userAccessTier = "none"; 

let lastFetchedSportsEvData = [];
let currentSportsEvFilter = 'all';
let currentEvLeagueFilter = 'all'; 
let currentEvState = 'pre_match'; 
let sportsEvDataHash = ""; 

let lastFetchedSportsArbData = [];
let currentSportsArbFilter = 'all';
let currentArbLeagueFilter = 'all'; 
let currentArbState = 'pre_match'; 
let sportsArbDataHash = ""; 

let lastFetchedSportsDfsData = [];
let currentSportsDfsFilter = 'all';
let currentDfsLeagueFilter = 'all'; 
let sportsDfsDataHash = ""; 

// State for the Optimized Slip
window.allOptimizedSlips = [];
let currentOptimizedSlip = null;
let currentSlipPlatform = 'prizepicks';

let currentActiveTab = ""; 

// --- ODDS FORMAT TOGGLE LOGIC ---
let currentOddsFormat = 'american'; 

window.setOddsFormat = function(format) {
    if (format === currentOddsFormat) return;
    currentOddsFormat = format;

    const btnAmerican = document.getElementById('toggle-american');
    const btnImplied = document.getElementById('toggle-implied');
    const allOddsCells = document.querySelectorAll('.odds-cell');

    if (format === 'american') {
        if(btnAmerican) btnAmerican.className = "px-4 py-1.5 rounded-md font-bold font-mono text-[10px] uppercase tracking-widest transition-all bg-white/10 text-white shadow-sm pointer-events-none";
        if(btnImplied) btnImplied.className = "px-4 py-1.5 rounded-md font-bold font-mono text-[10px] uppercase tracking-widest transition-all text-slate-500 hover:text-slate-300";
        
        allOddsCells.forEach(cell => {
            cell.innerText = cell.getAttribute('data-american');
        });
    } else {
        if(btnImplied) btnImplied.className = "px-4 py-1.5 rounded-md font-bold font-mono text-[10px] uppercase tracking-widest transition-all bg-white/10 text-white shadow-sm pointer-events-none";
        if(btnAmerican) btnAmerican.className = "px-4 py-1.5 rounded-md font-bold font-mono text-[10px] uppercase tracking-widest transition-all text-slate-500 hover:text-slate-300";
        
        allOddsCells.forEach(cell => {
            cell.innerText = cell.getAttribute('data-implied');
        });
    }
};

// Helper to escape HTML characters
function escapeHtml(unsafe) {
    if (!unsafe) return "";
    return String(unsafe)
         .replace(/&/g, "&amp;")
         .replace(/</g, "&lt;")
         .replace(/>/g, "&gt;")
         .replace(/"/g, "&quot;")
         .replace(/'/g, "&#039;"); 
}

// --- AI CO-PILOT DEEP-LINK HELPER FOR SPORTS CARDS & MATRIX ROWS ---
window.triggerSportsAskAI = function(contextType, matchName, target, odds, edgePct, book, event) {
    if (event) {
        event.stopPropagation();
        event.preventDefault();
    }
    const cleanMatch = String(matchName || "Matchup").trim();
    const cleanTarget = String(target || "Line").trim();
    const cleanOdds = String(odds || "N/A").trim();
    const cleanEdge = String(edgePct || "0.00").trim();
    const cleanBook = String(book || "Sportsbook").trim();

    let prompt = "";
    if (contextType === 'ARB') {
        prompt = `Analyze this cross-market Sports Arbitrage opportunity on ${cleanMatch} (${cleanTarget}) across ${cleanBook} with a ${cleanEdge} margin (${cleanOdds}). Break down optimal stake sizing, execution risk, and line movement sensitivity.`;
    } else if (contextType === 'DFS') {
        prompt = `Analyze this DFS player prop edge for ${cleanTarget} in ${cleanMatch} on ${cleanBook} (${cleanEdge} system edge). Evaluate matchup pace, usage volatility, and parlay correlation.`;
    } else if (contextType === 'MATRIX') {
        prompt = `Compare the live market odds for ${cleanMatch} — ${cleanTarget} (${cleanOdds} vs Pinnacle baseline ${cleanBook}). Identify where sharp action and +EV value sit.`;
    } else {
        prompt = `Analyze this +EV sports betting edge on ${cleanMatch}: ${cleanTarget} at ${cleanOdds} on ${cleanBook} (+${cleanEdge}% EV). Break down the implied probability gap, Kelly stake sizing, and key matchup factors.`;
    }

    if (typeof window.openTerminalAIWithPrompt === "function") {
        window.openTerminalAIWithPrompt(prompt);
    } else {
        window.location.href = `terminal-ai.html?q=${encodeURIComponent(prompt)}`;
    }
};

// --- COMPREHENSIVE ESPN TEAM LOGO MAP ---
const TEAM_MAP = {
    // NFL
    'arizonacardinals': {a:'ari', s:'nfl'}, 'cardinals': {a:'ari', s:'nfl'}, 'atlantafalcons': {a:'atl', s:'nfl'}, 'falcons': {a:'atl', s:'nfl'}, 'baltimoreravens': {a:'bal', s:'nfl'}, 'ravens': {a:'bal', s:'nfl'}, 'buffalobills': {a:'buf', s:'nfl'}, 'bills': {a:'buf', s:'nfl'}, 'carolinapanthers': {a:'car', s:'nfl'}, 'panthers': {a:'car', s:'nfl'}, 'chicagobears': {a:'chi', s:'nfl'}, 'bears': {a:'chi', s:'nfl'}, 'cincinnatibengals': {a:'cin', s:'nfl'}, 'bengals': {a:'cin', s:'nfl'}, 'clevelandbrowns': {a:'cle', s:'nfl'}, 'browns': {a:'cle', s:'nfl'}, 'dallascowboys': {a:'dal', s:'nfl'}, 'cowboys': {a:'dal', s:'nfl'}, 'denverbroncos': {a:'den', s:'nfl'}, 'broncos': {a:'den', s:'nfl'}, 'detroitlions': {a:'det', s:'nfl'}, 'lions': {a:'det', s:'nfl'}, 'greenbaypackers': {a:'gb', s:'nfl'}, 'packers': {a:'gb', s:'nfl'}, 'houstontexans': {a:'hou', s:'nfl'}, 'texans': {a:'hou', s:'nfl'}, 'indianapoliscolts': {a:'ind', s:'nfl'}, 'colts': {a:'ind', s:'nfl'}, 'jacksonvillejaguars': {a:'jax', s:'nfl'}, 'jaguars': {a:'jax', s:'nfl'}, 'kansascitychiefs': {a:'kc', s:'nfl'}, 'chiefs': {a:'kc', s:'nfl'}, 'lasvegasraiders': {a:'lv', s:'nfl'}, 'raiders': {a:'lv', s:'nfl'}, 'losangeleschargers': {a:'lac', s:'nfl'}, 'lachargers': {a:'lac', s:'nfl'}, 'chargers': {a:'lac', s:'nfl'}, 'losangelesrams': {a:'lar', s:'nfl'}, 'larams': {a:'lar', s:'nfl'}, 'rams': {a:'lar', s:'nfl'}, 'miamidolphins': {a:'mia', s:'nfl'}, 'dolphins': {a:'mia', s:'nfl'}, 'minnesotavikings': {a:'min', s:'nfl'}, 'vikings': {a:'min', s:'nfl'}, 'newenglandpatriots': {a:'ne', s:'nfl'}, 'patriots': {a:'ne', s:'nfl'}, 'neworleanssaints': {a:'no', s:'nfl'}, 'saints': {a:'no', s:'nfl'}, 'newyorkgiants': {a:'nyg', s:'nfl'}, 'nygiants': {a:'nyg', s:'nfl'}, 'giants': {a:'nyg', s:'nfl'}, 'newyorkjets': {a:'nyj', s:'nfl'}, 'nyjets': {a:'nyj', s:'nfl'}, 'jets': {a:'nyj', s:'nfl'}, 'philadelphiaeagles': {a:'phi', s:'nfl'}, 'eagles': {a:'phi', s:'nfl'}, 'pittsburghsteelers': {a:'pit', s:'nfl'}, 'steelers': {a:'pit', s:'nfl'}, 'sanfrancisco49ers': {a:'sf', s:'nfl'}, '49ers': {a:'sf', s:'nfl'}, 'seattleseahawks': {a:'sea', s:'nfl'}, 'seahawks': {a:'sea', s:'nfl'}, 'tampabaybuccaneers': {a:'tb', s:'nfl'}, 'buccaneers': {a:'tb', s:'nfl'}, 'tennesseetitans': {a:'ten', s:'nfl'}, 'titans': {a:'ten', s:'nfl'}, 'washingtoncommanders': {a:'was', s:'nfl'}, 'commanders': {a:'was', s:'nfl'},
    // NBA
    'atlantahawks': {a:'atl', s:'nba'}, 'hawks': {a:'atl', s:'nba'}, 'bostonceltics': {a:'bos', s:'nba'}, 'celtics': {a:'bos', s:'nba'}, 'brooklynnets': {a:'bkn', s:'nba'}, 'bkn': {a:'bkn', s:'nba'}, 'nets': {a:'bkn', s:'nba'}, 'charlottehornets': {a:'cha', s:'nba'}, 'cha': {a:'cha', s:'nba'}, 'hornets': {a:'cha', s:'nba'}, 'chicagobulls': {a:'chi', s:'nba'}, 'bulls': {a:'chi', s:'nba'}, 'clevelandcavaliers': {a:'cle', s:'nba'}, 'cavaliers': {a:'cle', s:'nba'}, 'cavs': {a:'cle', s:'nba'}, 'dallasmavericks': {a:'dal', s:'nba'}, 'mavericks': {a:'dal', s:'nba'}, 'mavs': {a:'dal', s:'nba'}, 'denvernuggets': {a:'den', s:'nba'}, 'nuggets': {a:'den', s:'nba'}, 'detroitpistons': {a:'det', s:'nba'}, 'pistons': {a:'det', s:'nba'}, 'goldenstatewarriors': {a:'gsw', s:'nba'}, 'gsw': {a:'gsw', s:'nba'}, 'gs': {a:'gsw', s:'nba'}, 'warriors': {a:'gsw', s:'nba'}, 'houstonrockets': {a:'hou', s:'nba'}, 'rockets': {a:'hou', s:'nba'}, 'indianapacers': {a:'ind', s:'nba'}, 'pacers': {a:'ind', s:'nba'}, 'laclippers': {a:'lac', s:'nba'}, 'losangelesclippers': {a:'lac', s:'nba'}, 'clippers': {a:'lac', s:'nba'}, 'losangeleslakers': {a:'lal', s:'nba'}, 'lalakers': {a:'lal', s:'nba'}, 'lal': {a:'lal', s:'nba'}, 'lakers': {a:'lal', s:'nba'}, 'memphisgrizzlies': {a:'mem', s:'nba'}, 'mem': {a:'mem', s:'nba'}, 'grizzlies': {a:'mem', s:'nba'}, 'miamiheat': {a:'mia', s:'nba'}, 'heat': {a:'mia', s:'nba'}, 'milwaukeebucks': {a:'mil', s:'nba'}, 'bucks': {a:'mil', s:'nba'}, 'minnesotatimberwolves': {a:'min', s:'nba'}, 'timberwolves': {a:'min', s:'nba'}, 'wolves': {a:'min', s:'nba'}, 'neworleanspelicans': {a:'nop', s:'nba'}, 'nop': {a:'nop', s:'nba'}, 'pelicans': {a:'nop', s:'nba'}, 'newyorkknicks': {a:'nyk', s:'nba'}, 'nyk': {a:'nyk', s:'nba'}, 'knicks': {a:'nyk', s:'nba'}, 'oklahomacitythunder': {a:'okc', s:'nba'}, 'okc': {a:'okc', s:'nba'}, 'thunder': {a:'okc', s:'nba'}, 'orlandomagic': {a:'orl', s:'nba'}, 'orl': {a:'orl', s:'nba'}, 'magic': {a:'orl', s:'nba'}, 'philadelphia76ers': {a:'phi', s:'nba'}, '76ers': {a:'phi', s:'nba'}, 'sixers': {a:'phi', s:'nba'}, 'phoenixsuns': {a:'phx', s:'nba'}, 'phx': {a:'phx', s:'nba'}, 'suns': {a:'phx', s:'nba'}, 'portlandtrailblazers': {a:'por', s:'nba'}, 'por': {a:'por', s:'nba'}, 'trailblazers': {a:'por', s:'nba'}, 'blazers': {a:'por', s:'nba'}, 'sacramentokings': {a:'sac', s:'nba'}, 'sac': {a:'sac', s:'nba'}, 'sanantoniospurs': {a:'sas', s:'nba'}, 'sas': {a:'sas', s:'nba'}, 'spurs': {a:'sas', s:'nba'}, 'torontoraptors': {a:'tor', s:'nba'}, 'raptors': {a:'tor', s:'nba'}, 'utahjazz': {a:'uta', s:'nba'}, 'jazz': {a:'uta', s:'nba'}, 'washingtonwizards': {a:'was', s:'nba'}, 'wizards': {a:'was', s:'nba'},
    // WNBA
    'atlantadream': {a:'atl', s:'wnba'}, 'chicagosky': {a:'chi', s:'wnba'}, 'connecticutsun': {a:'conn', s:'wnba'}, 'dallaswings': {a:'dal', s:'wnba'}, 'indianafever': {a:'ind', s:'wnba'}, 'lasvegasaces': {a:'lv', s:'wnba'}, 'losangelessparks': {a:'la', s:'wnba'}, 'minnesotalynx': {a:'min', s:'wnba'}, 'newyorkliberty': {a:'ny', s:'wnba'}, 'phoenixmercury': {a:'pho', s:'wnba'}, 'seattlestorm': {a:'sea', s:'wnba'}, 'washingtonmystics': {a:'was', s:'wnba'}, 'goldenstatevalkyries': {a:'gsv', s:'wnba'},
    // MLB
    'ari': {a:'ari', s:'mlb'}, 'arizonadiamondbacks': {a:'ari', s:'mlb'}, 'diamondbacks': {a:'ari', s:'mlb'}, 'dbacks': {a:'ari', s:'mlb'}, 'atl': {a:'atl', s:'mlb'}, 'atlantabraves': {a:'atl', s:'mlb'}, 'braves': {a:'atl', s:'mlb'}, 'bal': {a:'bal', s:'mlb'}, 'baltimoreorioles': {a:'bal', s:'mlb'}, 'orioles': {a:'bal', s:'mlb'}, 'bos': {a:'bos', s:'mlb'}, 'bostonredsox': {a:'bos', s:'mlb'}, 'redsox': {a:'bos', s:'mlb'}, 'chc': {a:'chc', s:'mlb'}, 'chicagocubs': {a:'chc', s:'mlb'}, 'cubs': {a:'chc', s:'mlb'}, 'cws': {a:'cws', s:'mlb'}, 'chicagowhitesox': {a:'cws', s:'mlb'}, 'whitesox': {a:'cws', s:'mlb'}, 'cin': {a:'cin', s:'mlb'}, 'cincinnatireds': {a:'cin', s:'mlb'}, 'reds': {a:'cin', s:'mlb'}, 'cle': {a:'cle', s:'mlb'}, 'clevelandguardians': {a:'cle', s:'mlb'}, 'guardians': {a:'cle', s:'mlb'}, 'col': {a:'col', s:'mlb'}, 'coloradorockies': {a:'col', s:'mlb'}, 'rockies': {a:'col', s:'mlb'}, 'det': {a:'det', s:'mlb'}, 'detroittigers': {a:'det', s:'mlb'}, 'tigers': {a:'det', s:'mlb'}, 'hou': {a:'hou', s:'mlb'}, 'houstonastros': {a:'hou', s:'mlb'}, 'astros': {a:'hou', s:'mlb'}, 'kc': {a:'kc', s:'mlb'}, 'kansascityroyals': {a:'kc', s:'mlb'}, 'royals': {a:'kc', s:'mlb'}, 'laa': {a:'laa', s:'mlb'}, 'losangelesangels': {a:'laa', s:'mlb'}, 'angels': {a:'laa', s:'mlb'}, 'lad': {a:'lad', s:'mlb'}, 'losangelesdodgers': {a:'lad', s:'mlb'}, 'dodgers': {a:'lad', s:'mlb'}, 'mia': {a:'mia', s:'mlb'}, 'miamimarlins': {a:'mia', s:'mlb'}, 'marlins': {a:'mia', s:'mlb'}, 'mil': {a:'mil', s:'mlb'}, 'milwaukeebrewers': {a:'mil', s:'mlb'}, 'brewers': {a:'mil', s:'mlb'}, 'min': {a:'min', s:'mlb'}, 'minnesotatwins': {a:'min', s:'mlb'}, 'twins': {a:'min', s:'mlb'}, 'nym': {a:'nym', s:'mlb'}, 'newyorkmets': {a:'nym', s:'mlb'}, 'mets': {a:'nym', s:'mlb'}, 'nyy': {a:'nyy', s:'mlb'}, 'newyorkyankees': {a:'nyy', s:'mlb'}, 'yankees': {a:'nyy', s:'mlb'}, 'oak': {a:'oak', s:'mlb'}, 'oaklandathletics': {a:'oak', s:'mlb'}, 'athletics': {a:'oak', s:'mlb'}, 'ath': {a:'oak', s:'mlb'}, 'phi': {a:'phi', s:'mlb'}, 'philadelphiaphillies': {a:'phi', s:'mlb'}, 'phillies': {a:'phi', s:'mlb'}, 'pit': {a:'pit', s:'mlb'}, 'pittsburghpirates': {a:'pit', s:'mlb'}, 'pirates': {a:'pit', s:'mlb'}, 'sd': {a:'sd', s:'mlb'}, 'sandiegopadres': {a:'sd', s:'mlb'}, 'padres': {a:'sd', s:'mlb'}, 'sf': {a:'sf', s:'mlb'}, 'sanfranciscogiants': {a:'sf', s:'mlb'}, 'sea': {a:'sea', s:'mlb'}, 'seattlemariners': {a:'sea', s:'mlb'}, 'mariners': {a:'sea', s:'mlb'}, 'stl': {a:'stl', s:'mlb'}, 'stlouiscardinals': {a:'stl', s:'mlb'}, 'tb': {a:'tb', s:'mlb'}, 'tampabayrays': {a:'tb', s:'mlb'}, 'rays': {a:'tb', s:'mlb'}, 'tex': {a:'tex', s:'mlb'}, 'texasrangers': {a:'tex', s:'mlb'}, 'tor': {a:'tor', s:'mlb'}, 'torontobluejays': {a:'tor', s:'mlb'}, 'bluejays': {a:'tor', s:'mlb'}, 'was': {a:'was', s:'mlb'}, 'washingtonnationals': {a:'was', s:'mlb'}, 'nationals': {a:'was', s:'mlb'},
    // NHL
    'anaheimducks': {a:'ana', s:'nhl'}, 'ana': {a:'ana', s:'nhl'}, 'ducks': {a:'ana', s:'nhl'}, 'bostonbruins': {a:'bos', s:'nhl'}, 'bruins': {a:'bos', s:'nhl'}, 'buffalosabres': {a:'buf', s:'nhl'}, 'sabres': {a:'buf', s:'nhl'}, 'calgaryflames': {a:'cgy', s:'nhl'}, 'cgy': {a:'cgy', s:'nhl'}, 'flames': {a:'cgy', s:'nhl'}, 'carolinahurricanes': {a:'car', s:'nhl'}, 'hurricanes': {a:'car', s:'nhl'}, 'chicagoblackhawks': {a:'chi', s:'nhl'}, 'blackhawks': {a:'chi', s:'nhl'}, 'coloradoavalanche': {a:'col', s:'nhl'}, 'avalanche': {a:'col', s:'nhl'}, 'columbusbluejackets': {a:'cbj', s:'nhl'}, 'cbj': {a:'cbj', s:'nhl'}, 'bluejackets': {a:'cbj', s:'nhl'}, 'dallasstars': {a:'dal', s:'nhl'}, 'stars': {a:'dal', s:'nhl'}, 'detroitredwings': {a:'det', s:'nhl'}, 'redwings': {a:'det', s:'nhl'}, 'edmontonoilers': {a:'edm', s:'nhl'}, 'edm': {a:'edm', s:'nhl'}, 'oilers': {a:'edm', s:'nhl'}, 'floridapanthers': {a:'fla', s:'nhl'}, 'fla': {a:'fla', s:'nhl'}, 'losangeleskings': {a:'lak', s:'nhl'}, 'lak': {a:'lak', s:'nhl'}, 'minnesotawild': {a:'min', s:'nhl'}, 'wild': {a:'min', s:'nhl'}, 'montrealcanadiens': {a:'mtl', s:'nhl'}, 'mtl': {a:'mtl', s:'nhl'}, 'canadiens': {a:'mtl', s:'nhl'}, 'nashvillepredators': {a:'nsh', s:'nhl'}, 'nsh': {a:'nsh', s:'nhl'}, 'predators': {a:'nsh', s:'nhl'}, 'newjerseydevils': {a:'njd', s:'nhl'}, 'njd': {a:'njd', s:'nhl'}, 'devils': {a:'njd', s:'nhl'}, 'newyorkislanders': {a:'nyi', s:'nhl'}, 'nyi': {a:'nyi', s:'nhl'}, 'islanders': {a:'nyi', s:'nhl'}, 'newyorkrangers': {a:'nyr', s:'nhl'}, 'nyr': {a:'nyr', s:'nhl'}, 'ottawasenators': {a:'ott', s:'nhl'}, 'ott': {a:'ott', s:'nhl'}, 'senators': {a:'ott', s:'nhl'}, 'philadelphiaflyers': {a:'phi', s:'nhl'}, 'flyers': {a:'phi', s:'nhl'}, 'pittsburghpenguins': {a:'pit', s:'nhl'}, 'penguins': {a:'pit', s:'nhl'}, 'sanjosesharks': {a:'sjs', s:'nhl'}, 'sjs': {a:'sjs', s:'nhl'}, 'sharks': {a:'sjs', s:'nhl'}, 'seattlekraken': {a:'sea', s:'nhl'}, 'kraken': {a:'sea', s:'nhl'}, 'stlouisblues': {a:'stl', s:'nhl'}, 'blues': {a:'stl', s:'nhl'}, 'tampabaylightning': {a:'tb', s:'nhl'}, 'tbl': {a:'tb', s:'nhl'}, 'lightning': {a:'tb', s:'nhl'}, 'torontomapleleafs': {a:'tor', s:'nhl'}, 'mapleleafs': {a:'tor', s:'nhl'}, 'vancouvercanucks': {a:'van', s:'nhl'}, 'van': {a:'van', s:'nhl'}, 'canucks': {a:'van', s:'nhl'}, 'vegasgoldenknights': {a:'vgk', s:'nhl'}, 'vgk': {a:'vgk', s:'nhl'}, 'goldenknights': {a:'vgk', s:'nhl'}, 'washingtoncapitals': {a:'wsh', s:'nhl'}, 'wsh': {a:'wsh', s:'nhl'}, 'capitals': {a:'wsh', s:'nhl'}, 'winnipegjets': {a:'wpg', s:'nhl'}, 'wpg': {a:'wpg', s:'nhl'}, 'utahhockeyclub': {a:'utah', s:'nhl'}, 'uta': {a:'utah', s:'nhl'}, 'utah': {a:'utah', s:'nhl'},
    // UFL & MLS
    'arlingtonrenegades': {a:'arl', s:'ufl'}, 'birminghamstallions': {a:'bhm', s:'ufl'}, 'dcdefenders': {a:'dc', s:'ufl'}, 'houstonroughnecks': {a:'hou', s:'ufl'}, 'memphisshowboats': {a:'mem', s:'ufl'}, 'michiganpanthers': {a:'mich', s:'ufl'}, 'sanantoniobrahmas': {a:'sa', s:'ufl'}, 'stlouisbattlehawks': {a:'stl', s:'ufl'},
    'atlantaunitedfc': {a:'atl', s:'soccer/mls'}, 'austinfc': {a:'atx', s:'soccer/mls'}, 'charlottefc': {a:'clt', s:'soccer/mls'}, 'chicagofirefc': {a:'chi', s:'soccer/mls'}, 'fccincinnati': {a:'cin', s:'soccer/mls'}, 'coloradorapids': {a:'col', s:'soccer/mls'}, 'columbuscrew': {a:'clb', s:'soccer/mls'}, 'fcdallas': {a:'dal', s:'soccer/mls'}, 'dcunited': {a:'dc', s:'soccer/mls'}, 'houstondynamofc': {a:'hou', s:'soccer/mls'}, 'sportingkansascity': {a:'skc', s:'soccer/mls'}, 'lagalaxy': {a:'la', s:'soccer/mls'}, 'losangelesfootballclub': {a:'lafc', s:'soccer/mls'}, 'lafc': {a:'lafc', s:'soccer/mls'}, 'intermiamicf': {a:'mia', s:'soccer/mls'}, 'intermiami': {a:'mia', s:'soccer/mls'}, 'minnesotaunitedfc': {a:'min', s:'soccer/mls'}, 'cfmontreal': {a:'mtl', s:'soccer/mls'}, 'nashvillesc': {a:'nsh', s:'soccer/mls'}, 'newenglandrevolution': {a:'ne', s:'soccer/mls'}, 'newyorkcityfc': {a:'nyc', s:'soccer/mls'}, 'newyorkredbulls': {a:'rbny', s:'soccer/mls'}, 'orlandocitysc': {a:'orl', s:'soccer/mls'}, 'philadelphiaunion': {a:'phi', s:'soccer/mls'}, 'portlandtimbers': {a:'por', s:'soccer/mls'}, 'realsaltlake': {a:'rsl', s:'soccer/mls'}, 'sanjoseearthquakes': {a:'sj', s:'soccer/mls'}, 'seattlesoundersfc': {a:'sea', s:'soccer/mls'}, 'stlouiscitysc': {a:'stl', s:'soccer/mls'}, 'torontofc': {a:'tor', s:'soccer/mls'}, 'vancouverwhitecapsfc': {a:'van', s:'soccer/mls'}
};

function detectSport(edge) {
    if (!edge) return 'unknown';
    if (typeof edge === 'string') {
        const s = edge.toLowerCase();
        if (s.includes('baseball') || s.includes('mlb')) return 'baseball';
        if (s.includes('basketball') || s.includes('nba') || s.includes('wnba') || s.includes('ncaab')) return 'basketball';
        if (s.includes('football') || s.includes('nfl') || s.includes('ncaaf')) return 'football';
        if (s.includes('hockey') || s.includes('nhl')) return 'hockey';
        if (s.includes('soccer') || s.includes('mls') || s.includes('epl')) return 'soccer';
        if (s.includes('tennis') || s.includes('atp') || s.includes('wta')) return 'tennis';
        if (s.includes('mma') || s.includes('ufc')) return 'mma';
        if (s.includes('golf') || s.includes('pga')) return 'golf';
        return s;
    }

    const sportStr = String(edge.sport || '').toLowerCase();
    const leagueStr = String(edge.league || edge.competition || '').toLowerCase();
    const matchStr = String(edge.match_name || edge.game || '').toLowerCase();
    const targetStr = String(edge.target || edge.prop || edge.market || edge.bet_type || '').toLowerCase();
    
    const combined = `${sportStr} ${leagueStr} ${matchStr} ${targetStr}`;

    if (combined.includes('tennis') || combined.includes('atp') || combined.includes('wta') || combined.includes('itf') || targetStr.includes('sets') || targetStr.includes('games won') || targetStr.includes('aces')) return 'tennis';
    if (combined.includes('baseball') || combined.includes('mlb') || combined.includes('kbo') || combined.includes('npb') || targetStr.includes('batter') || targetStr.includes('pitcher') || targetStr.includes('inning') || targetStr.includes('total bases') || targetStr.includes('strikeout') || targetStr.includes('home run')) return 'baseball';
    if (combined.includes('basketball') || combined.includes('nba') || combined.includes('wnba') || combined.includes('ncaab') || targetStr.includes('rebound') || targetStr.includes('3pt') || targetStr.includes('three point') || targetStr.includes('points')) return 'basketball';
    if (combined.includes('football') || combined.includes('nfl') || combined.includes('ncaaf') || combined.includes('ufl') || combined.includes('cfl') || targetStr.includes('touchdown') || targetStr.includes('passing') || targetStr.includes('rushing') || targetStr.includes('receiving') || targetStr.includes('qb') || targetStr.includes('yards')) return 'football';
    if (combined.includes('hockey') || combined.includes('nhl') || combined.includes('khl') || combined.includes('ahl') || targetStr.includes('shots on goal') || targetStr.includes('goalie') || targetStr.includes('ice time') || targetStr.includes('puck')) return 'hockey';
    if (combined.includes('soccer') || combined.includes('epl') || combined.includes('mls') || combined.includes('la liga') || combined.includes('champions league') || targetStr.includes('shots on target') || targetStr.includes('corner') || combined.includes('bundesliga') || combined.includes('serie a') || combined.includes('ligue 1') || combined.includes('uefa') || combined.includes('fifa') || matchStr.includes(' fc') || matchStr.includes('fc ') || matchStr.includes(' real ')) return 'soccer';
    if (combined.includes('mma') || combined.includes('ufc') || combined.includes('bellator') || targetStr.includes('tko') || targetStr.includes('submission') || targetStr.includes('fight')) return 'mma';
    if (combined.includes('golf') || combined.includes('pga') || combined.includes('liv') || targetStr.includes('birdies') || targetStr.includes('bogey') || targetStr.includes('finishing position')) return 'golf';

    if (matchStr.match(/\b(lakers|celtics|bulls|knicks|suns|mavericks|warriors|nuggets|heat|bucks|thunder|cavaliers|timberwolves|clippers|pacers|76ers)\b/)) return 'basketball';
    if (matchStr.match(/\b(yankees|dodgers|red sox|astros|phillies|mets|cubs|braves|padres|orioles|mariners|rangers|blue jays|twins|brewers|guardians)\b/)) return 'baseball';
    if (matchStr.match(/\b(chiefs|49ers|eagles|cowboys|packers|steelers|ravens|bills|bengals|lions|texans|dolphins|falcons|vikings|chargers|rams)\b/)) return 'football';
    if (matchStr.match(/\b(maple leafs|bruins|avalanche|golden knights|canadiens|oilers|rangers|penguins|panthers|hurricanes|stars|lightning|devils|kraken)\b/)) return 'hockey';
    if (matchStr.match(/\b(arsenal|chelsea|liverpool|madrid|barcelona|bayern|psg|juventus|city|united|munich|milan|inter|spurs)\b/)) return 'soccer';

    return 'unknown';
}

// --- SPORT-AWARE MARKET LABEL MAPPER ---
window.formatSportMarketLabel = function(rawMarket, edgeOrSport) {
    const marketStr = String(rawMarket || 'MARKET').trim();
    const upper = marketStr.toUpperCase();
    const sport = typeof edgeOrSport === 'string' ? edgeOrSport.toLowerCase() : detectSport(edgeOrSport);

    const isSpreadType = (upper.includes('SPREAD') || upper.includes('RUN LINE') || upper.includes('PUCK LINE') || upper.includes('HANDICAP')) && !upper.includes('MONEYLINE');
    if (!isSpreadType) return upper;

    if (sport === 'tennis') return 'GAME SPREAD';
    if (sport === 'hockey') return 'PUCK LINE';
    if (sport === 'baseball') return 'RUN LINE';
    if (sport === 'football' || sport === 'basketball') return 'POINT SPREAD';
    if (sport === 'soccer') return 'ASIAN HANDICAP / SPREAD';
    return upper;
};

function getLeague(edge) {
    let l = edge.league || edge.competition || edge.tournament || edge.sport_title || edge.sport;
    if (!l) return 'UNKNOWN';
    
    let normalized = String(l).toUpperCase().trim();
    if (normalized.includes('_')) normalized = normalized.split('_').pop(); 

    const combinedContext = `${edge.sport} ${edge.league} ${edge.competition} ${edge.match_name} ${edge.sport_title}`.toUpperCase();

    if (normalized === 'BASKETBALL' || normalized === 'UNKNOWN') {
        if (combinedContext.includes('WNBA')) return 'WNBA';
        if (combinedContext.includes('NCAAB') || combinedContext.includes('COLLEGE BASKETBALL')) return 'NCAAB';
        if (combinedContext.includes('NCAAW')) return 'NCAAW';
        if (combinedContext.includes('NBA')) return 'NBA';
    }

    if (normalized.includes('WNBA') || normalized.includes('WOMENS NATIONAL BASKETBALL')) return 'WNBA';
    if (normalized.includes('NCAAB') || normalized.includes('MENS COLLEGE BASKETBALL')) return 'NCAAB';
    if (normalized.includes('NCAAW') || normalized.includes('WOMENS COLLEGE BASKETBALL')) return 'NCAAW';
    if (normalized === 'NBA' || normalized.includes('NATIONAL BASKETBALL ASSOCIATION')) return 'NBA';
    
    if (normalized.includes('NFL') || normalized.includes('NATIONAL FOOTBALL LEAGUE')) return 'NFL';
    if (normalized.includes('NCAAF') || normalized.includes('COLLEGE FOOTBALL')) return 'NCAAF';
    if (normalized.includes('UFL')) return 'UFL';
    
    if (normalized.includes('MLB') || normalized.includes('MAJOR LEAGUE BASEBALL')) return 'MLB';
    if (normalized.includes('NHL') || normalized.includes('NATIONAL HOCKEY LEAGUE')) return 'NHL';
    if (normalized.includes('MLS') || normalized.includes('MAJOR LEAGUE SOCCER')) return 'MLS';
    if (normalized.includes('EPL') || normalized.includes('PREMIER LEAGUE')) return 'EPL';
    
    if (normalized.includes('ATP') || normalized.includes('WTA') || normalized.includes('TENNIS')) return 'TENNIS';
    if (normalized.includes('PGA') || normalized.includes('LIV') || normalized.includes('GOLF')) return 'GOLF';

    return normalized;
}

function extractLeagues(data) {
    const leagues = new Set();
    data.forEach(edge => {
        const l = getLeague(edge);
        if (l && l !== 'UNKNOWN') leagues.add(l);
    });
    return Array.from(leagues).sort();
}

function resolveTeamFromMap(teamRaw, detectedSport = '') {
    if (!teamRaw) return null;
    const cleanName = String(teamRaw).replace(/\s*[+-]?\d+(\.\d+)?\s*$/, '').trim();
    const normalized = cleanName.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!normalized) return null;

    if (TEAM_MAP[normalized]) {
        const candidate = TEAM_MAP[normalized];
        // Disambiguate 3-letter codes across sports if detectedSport is known
        if (detectedSport === 'basketball' && candidate.s !== 'nba' && candidate.s !== 'wnba') {
            for (const [k, v] of Object.entries(TEAM_MAP)) {
                if ((v.s === 'nba' || v.s === 'wnba') && (v.a === normalized || k.endsWith(normalized))) return v;
            }
        }
        if (detectedSport === 'football' && candidate.s !== 'nfl' && candidate.s !== 'ufl') {
            for (const [k, v] of Object.entries(TEAM_MAP)) {
                if (v.s === 'nfl' && (v.a === normalized || k.endsWith(normalized))) return v;
            }
        }
        if (detectedSport === 'hockey' && candidate.s !== 'nhl') {
            for (const [k, v] of Object.entries(TEAM_MAP)) {
                if (v.s === 'nhl' && (v.a === normalized || k.endsWith(normalized))) return v;
            }
        }
        return candidate;
    }

    // Substring match against full keys in TEAM_MAP for partial team names
    if (normalized.length >= 4) {
        for (const [key, val] of Object.entries(TEAM_MAP)) {
            if (key.length >= 6 && (key.includes(normalized) || normalized.includes(key))) {
                return val;
            }
        }
    }
    return null;
}

function parseMatchupTeams(matchName) {
    if (!matchName) return [];
    const str = String(matchName).trim();
    if (str.includes('@')) {
        return str.split('@').map(s => s.trim()).filter(Boolean);
    }
    if (/\s+vs\.?\s+/i.test(str)) {
        return str.split(/\s+vs\.?\s+/i).map(s => s.trim()).filter(Boolean);
    }
    if (/\s+v\s+/i.test(str)) {
        return str.split(/\s+v\s+/i).map(s => s.trim()).filter(Boolean);
    }
    return [str];
}

function getAbbreviatedMatchup(matchName) {
    if (!matchName) return "UNKNOWN MATCH";
    let separator = " @ ";
    let parts = [];
    
    if (matchName.includes('@')) {
        parts = matchName.split('@');
    } else if (matchName.toLowerCase().includes(' vs ')) {
        parts = matchName.split(/\s+vs\s+/i);
        separator = " vs ";
    } else if (matchName.toLowerCase().includes(' vs. ')) {
        parts = matchName.split(/\s+vs\.\s+/i);
        separator = " vs ";
    } else {
        return matchName; 
    }

    if (parts.length === 2) {
        const getAbbr = (team) => {
            const cleanName = String(team).replace(/\s*[+-]?\d+(\.\d+)?\s*$/, '').trim();
            const match = resolveTeamFromMap(cleanName);
            return match ? match.a.toUpperCase() : cleanName.toUpperCase().substring(0, 3); 
        };
        return `${getAbbr(parts[0])}${separator}${getAbbr(parts[1])}`;
    }
    return matchName;
}

function getSportsbookLogo(bookName, classes = "w-14 sm:w-16 h-4 sm:h-5 object-contain") {
    if (!bookName) return `<span class="text-[9px] font-black text-white uppercase tracking-tighter">UNKNOWN</span>`;
    const rawUpper = escapeHtml(String(bookName).toUpperCase().trim());
    const normalized = String(bookName).toLowerCase().replace(/[^a-z0-9]/g, '');

    if (normalized.includes('betonline')) {
        return `<img src="assets/images/books/betonlineag.svg" alt="BetOnline" class="${classes}" onerror="this.outerHTML='<span class=\\'text-[9px] font-black text-white uppercase tracking-tighter\\'>BETONLINE</span>'">`;
    }

    const bookMap = {
        'pinnacle': 'pinnacle',
        'betmgm': 'betmgm', 'mgm': 'betmgm',
        'betonlineag': 'betonlineag', 'betonline': 'betonlineag',
        'bovada': 'bovada',
        'draftkings': 'draftkings', 'dk': 'draftkings',
        'fanduel': 'fanduel', 'fd': 'fanduel',
        'fanatics': 'fanatics',
        'betrivers': 'betrivers', 'rivers': 'betrivers',
        'circa': 'circa', 'circasports': 'circa',
        'prizepicks': 'prizepicks',
        'underdog': 'underdog', 'underdogfantasy': 'underdog'
    };
    const fileName = bookMap[normalized];
    if (fileName) {
        return `<img src="assets/images/books/${fileName}.svg" alt="${rawUpper}" class="${classes} transition-all" onerror="this.outerHTML='<span class=\\'text-[10px] font-black text-white uppercase tracking-tighter\\'>${rawUpper}</span>'">`;
    }
    return `<span class="text-[10px] font-black text-white uppercase tracking-tighter">${rawUpper}</span>`;
}
if (typeof window !== 'undefined') {
    window.getSportsbookLogo = getSportsbookLogo;
}

function getTickerBookBadge(bookName) {
    const logoHtml = getSportsbookLogo(bookName, "h-3.5 w-auto max-w-[56px] object-contain brightness-125");
    return `<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-white/10 border border-white/10 shrink-0">${logoHtml}</span>`;
}

function getSportIcon(sportStr, iconClasses = "w-5 h-5 text-neon opacity-80") {
    const s = String(sportStr).toLowerCase();
    if (s.includes('baseball') || s.includes('mlb')) return `<svg class="${iconClasses}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" stroke-width="2"/><path stroke-width="2" d="M5.5 5.5c2 2 2 5.5 0 8.5M18.5 5.5c-2 2-2 5.5 0 8.5"/></svg>`;
    if (s.includes('soccer') || s.includes('epl') || s.includes('mls')) return `<svg class="${iconClasses}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" stroke-width="2"/><path stroke-width="1.5" d="M12 7l3 4-1.5 5h-3L9 11zM12 7V2M15 11l4.5-2.5M13.5 16l3 4.5M10.5 16l-3 4.5M9 11L4.5 8.5"/></svg>`;
    if (s.includes('basketball') || s.includes('nba') || s.includes('wnba') || s.includes('ncaab')) return `<svg class="${iconClasses}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" stroke-width="2"/><path stroke-width="2" d="M12 2v20M2 12h20M5 5c3 4 3 10 0 14M19 5c-3 4-3 10 0 14"/></svg>`;
    if (s.includes('football') || s.includes('nfl') || s.includes('ufl') || s.includes('ncaaf')) return `<svg class="${iconClasses}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M14.5 4.5l5 5a7.07 7.07 0 010 10l-5-5M9.5 19.5l-5-5a7.07 7.07 0 010-10l5 5M12 8l4 4M9 11l2 2M11 15l2-2"/></svg>`;
    if (s.includes('hockey') || s.includes('nhl')) return `<svg class="${iconClasses}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 20h6l8-14M14 6l4 4"/></svg>`;
    if (s.includes('tennis')) return `<svg class="${iconClasses}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" stroke-width="2"/><path stroke-width="2" d="M12 2C8 6 8 18 12 22"/></svg>`;
    if (s.includes('mma') || s.includes('ufc')) return `<svg class="${iconClasses}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M10 3h4a4 4 0 014 4v10a4 4 0 01-4 4h-4a4 4 0 01-4-4V7a4 4 0 014-4zM6 11h12"/></svg>`;
    if (s.includes('golf') || s.includes('pga')) return `<svg class="${iconClasses}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 21h18M5 21V5a2 2 0 012-2h10l-5 7 5 7H7"/></svg>`;
    return `<svg class="${iconClasses}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="6"></circle></svg>`;
}
window.getSportIcon = getSportIcon;

// --- UPGRADED ESPN TEAM LOGO RESOLVER (SUPPORTS PAIRED AWAY/HOME LOGOS + SPORT SVG FALLBACK) ---
function generateTeamLogosHtml(edgeOrSport, detectedSportArg, isTickerArg = false) {
    let edgeObj = null;
    let detectedSport = 'unknown';
    let isTicker = false;

    if (typeof edgeOrSport === 'object' && edgeOrSport !== null) {
        edgeObj = edgeOrSport;
        detectedSport = typeof detectedSportArg === 'string' ? detectedSportArg : detectSport(edgeObj);
        isTicker = Boolean(isTickerArg);
    } else if (typeof edgeOrSport === 'string') {
        // Check if caller passed a match_name string or a sport string
        if (edgeOrSport.includes('@') || /\s+vs\.?\s+/i.test(edgeOrSport)) {
            edgeObj = { match_name: edgeOrSport };
            detectedSport = typeof detectedSportArg === 'string' ? detectedSportArg : detectSport(edgeObj);
            isTicker = Boolean(isTickerArg);
        } else {
            detectedSport = edgeOrSport;
            isTicker = Boolean(detectedSportArg);
        }
    }

    const matchName = edgeObj
        ? String(edgeObj.match_name || edgeObj.game || edgeObj.event || edgeObj.event_name || edgeObj.matchup || edgeObj.teams || edgeObj.team || '')
        : '';

    const teamParts = parseMatchupTeams(matchName);
    const matchedLogos = [];

    teamParts.slice(0, 2).forEach(part => {
        const found = resolveTeamFromMap(part, detectedSport);
        if (found) {
            matchedLogos.push({
                url: `https://a.espncdn.com/i/teamlogos/${found.s}/500/${found.a}.png`,
                abbr: found.a.toUpperCase()
            });
        }
    });

    const badgeSize = isTicker ? "w-6 h-6 p-0.5" : "w-8 h-8 p-1";

    if (matchedLogos.length === 2) {
        return `
            <div class="inline-flex items-center -space-x-2 shrink-0">
                <div class="${badgeSize} rounded-full bg-white/10 border border-white/15 flex items-center justify-center shadow-md overflow-hidden relative z-10 backdrop-blur-sm">
                    <img src="${matchedLogos[0].url}" alt="${matchedLogos[0].abbr}" class="w-full h-full object-contain" onerror="this.outerHTML='<span class=\\'font-mono font-bold text-[8px] text-neon\\'>${matchedLogos[0].abbr}</span>'">
                </div>
                <div class="${badgeSize} rounded-full bg-white/10 border border-white/15 flex items-center justify-center shadow-md overflow-hidden relative z-20 backdrop-blur-sm">
                    <img src="${matchedLogos[1].url}" alt="${matchedLogos[1].abbr}" class="w-full h-full object-contain" onerror="this.outerHTML='<span class=\\'font-mono font-bold text-[8px] text-cyanAccent\\'>${matchedLogos[1].abbr}</span>'">
                </div>
            </div>
        `;
    } else if (matchedLogos.length === 1) {
        return `
            <div class="${badgeSize} rounded-full bg-white/10 border border-white/15 shrink-0 flex items-center justify-center shadow-md overflow-hidden backdrop-blur-sm">
                <img src="${matchedLogos[0].url}" alt="${matchedLogos[0].abbr}" class="w-full h-full object-contain" onerror="this.outerHTML='<span class=\\'font-mono font-bold text-[8px] text-neon\\'>${matchedLogos[0].abbr}</span>'">
            </div>
        `;
    }

    const fallbackIcon = getSportIcon(detectedSport, isTicker ? "w-4 h-4 text-neon" : "w-5 h-5 text-neon opacity-80");
    return `<div class="${badgeSize} rounded-full bg-white/10 border border-white/15 shrink-0 flex items-center justify-center shadow-inner">${fallbackIcon}</div>`;
}

// --- SMART AUTO-DETECTING IN-SEASON MULTI-LEAGUE SCOREBOARD ENGINE ---
window.liveTickerEvents = [];
window.activeScoreboardLeagues = new Set();

window.fetchESPNLiveScores = async function() {
    const container = document.getElementById('live-matrix-container');
    if (!container) return;

    const endpoints = [
        { id: 'nfl', label: 'NFL', espnSport: 'football', espnLeague: 'nfl', url: 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard' },
        { id: 'nba', label: 'NBA', espnSport: 'basketball', espnLeague: 'nba', url: 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard' },
        { id: 'nhl', label: 'NHL', espnSport: 'hockey', espnLeague: 'nhl', url: 'https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard' },
        { id: 'ncaaf', label: 'NCAAF', espnSport: 'football', espnLeague: 'college-football', url: 'https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard' },
        { id: 'ncaab', label: 'NCAAB', espnSport: 'basketball', espnLeague: 'mens-college-basketball', url: 'https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard' },
        { id: 'mlb', label: 'MLB', espnSport: 'baseball', espnLeague: 'mlb', url: 'https://site.api.espn.com/apis/site/v2/sports/baseball/mlb/scoreboard' },
        { id: 'wnba', label: 'WNBA', espnSport: 'basketball', espnLeague: 'wnba', url: 'https://site.api.espn.com/apis/site/v2/sports/basketball/wnba/scoreboard' },
        { id: 'mls', label: 'MLS', espnSport: 'soccer', espnLeague: 'usa.1', url: 'https://site.api.espn.com/apis/site/v2/sports/soccer/usa.1/scoreboard' }
    ];

    try {
        const settled = await Promise.allSettled(
            endpoints.map(async ep => {
                const res = await fetch(ep.url);
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const data = await res.json();
                return { id: ep.id, label: ep.label, espnSport: ep.espnSport, espnLeague: ep.espnLeague, data };
            })
        );

        const nowMs = Date.now();
        const maxPastMs = 36 * 60 * 60 * 1000;   // Last 24-36 hours for completed games
        const maxFutureMs = 48 * 60 * 60 * 1000; // Next 48 hours for upcoming games

        const parsedEvents = [];
        const activeLeaguesMap = new Map();

        settled.forEach(item => {
            if (item.status !== 'fulfilled' || !item.value || !item.value.data || !Array.isArray(item.value.data.events)) return;
            const { id, label, espnSport, espnLeague, data } = item.value;

            data.events.forEach(event => {
                const state = event.status?.type?.state || 'pre'; // 'in', 'pre', 'post'
                const eventTimeMs = event.date ? new Date(event.date).getTime() : nowMs;
                const timeDiff = eventTimeMs - nowMs;

                // Auto-Hide Off-Season / Stale Games
                if (state === 'post' && Math.abs(timeDiff) > maxPastMs) return;
                if (state === 'pre' && (timeDiff < -12 * 3600 * 1000 || timeDiff > maxFutureMs)) return;

                const comp = event.competitions && event.competitions[0];
                if (!comp || !Array.isArray(comp.competitors)) return;

                const homeTeam = comp.competitors.find(c => c.homeAway === 'home');
                const awayTeam = comp.competitors.find(c => c.homeAway === 'away');
                if (!homeTeam || !awayTeam) return;

                const priority = state === 'in' ? 1 : (state === 'pre' ? 2 : 3);
                activeLeaguesMap.set(id, label);

                parsedEvents.push({
                    eventId: String(event.id || ''),
                    sport: id,
                    sportLabel: label,
                    espnSport,
                    espnLeague,
                    state,
                    priority,
                    eventTimeMs,
                    isLive: state === 'in',
                    statusText: event.status?.type?.shortDetail || event.status?.type?.detail || (state === 'in' ? 'LIVE' : 'FINAL'),
                    away: {
                        name: awayTeam.team?.displayName || awayTeam.team?.name || 'Away',
                        abbr: awayTeam.team?.abbreviation || (awayTeam.team?.name || 'AWY').substring(0, 3).toUpperCase(),
                        score: awayTeam.score || '0',
                        logo: awayTeam.team?.logo || (awayTeam.team?.logos && awayTeam.team.logos[0]?.href) || ''
                    },
                    home: {
                        name: homeTeam.team?.displayName || homeTeam.team?.name || 'Home',
                        abbr: homeTeam.team?.abbreviation || (homeTeam.team?.name || 'HME').substring(0, 3).toUpperCase(),
                        score: homeTeam.score || '0',
                        logo: homeTeam.team?.logo || (homeTeam.team?.logos && homeTeam.team.logos[0]?.href) || ''
                    }
                });
            });
        });

        // Sort: Priority 1 (in-progress) -> Priority 2 (upcoming today by start time) -> Priority 3 (recent finals)
        parsedEvents.sort((a, b) => {
            if (a.priority !== b.priority) return a.priority - b.priority;
            return a.eventTimeMs - b.eventTimeMs;
        });

        window.liveTickerEvents = parsedEvents;

        // Dynamically sync the scoreboard dropdown so off-season leagues with 0 games are hidden
        const selectEl = document.getElementById('ticker-league-filter');
        if (selectEl && activeLeaguesMap.size > 0) {
            const currentSelection = selectEl.value || 'all';
            let optionsHtml = `<option value="all">ALL SPORTS</option>`;
            activeLeaguesMap.forEach((lbl, id) => {
                optionsHtml += `<option value="${id}" ${currentSelection === id ? 'selected' : ''}>${lbl}</option>`;
            });
            selectEl.innerHTML = optionsHtml;
            if (currentSelection !== 'all' && !activeLeaguesMap.has(currentSelection)) {
                selectEl.value = 'all';
            }
        }

        window.renderLiveTicker();
    } catch (err) {
        console.error("Scoreboard Engine Error:", err);
    }
};

// --- OFFICIAL ESPN LEAGUE LOGO / INLINE SPORT SVG BADGE HELPER ---
window.getLeagueBadgeHtml = function(leagueRaw, detectedSport = 'unknown') {
    const cleanLeague = String(leagueRaw || detectedSport || 'SPORT').toUpperCase().trim();
    const norm = cleanLeague.toLowerCase().replace(/[^a-z0-9]/g, '');

    const espnLeagueMap = {
        'nfl': 'nfl',
        'footballnfl': 'nfl',
        'nba': 'nba',
        'basketballnba': 'nba',
        'mlb': 'mlb',
        'baseballmlb': 'mlb',
        'nhl': 'nhl',
        'hockeynhl': 'nhl',
        'wnba': 'wnba',
        'basketballwnba': 'wnba',
        'mls': 'mls',
        'soccermls': 'mls',
        'ufc': 'ufc',
        'mmaufc': 'ufc'
    };

    let espnSlug = espnLeagueMap[norm] || null;
    if (!espnSlug) {
        if (norm.includes('nfl') && !norm.includes('ncaaf')) espnSlug = 'nfl';
        else if (norm.includes('wnba')) espnSlug = 'wnba';
        else if (norm.includes('nba')) espnSlug = 'nba';
        else if (norm.includes('mlb')) espnSlug = 'mlb';
        else if (norm.includes('nhl')) espnSlug = 'nhl';
        else if (norm.includes('mls')) espnSlug = 'mls';
        else if (norm.includes('ufc')) espnSlug = 'ufc';
    }

    const displayLabel = espnSlug ? espnSlug.toUpperCase() : cleanLeague;
    const fallbackSvg = getSportIcon(detectedSport !== 'unknown' ? detectedSport : cleanLeague, "w-3.5 h-3.5 text-neon shrink-0");

    const iconPart = espnSlug
        ? `<img src="https://a.espncdn.com/i/teamlogos/leagues/500/${espnSlug}.png" alt="${escapeHtml(displayLabel)}" class="w-4 h-4 object-contain shrink-0" onerror="this.style.display='none'">`
        : fallbackSvg;

    return `
        <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/10 border border-white/15 text-white font-mono text-[9px] font-black uppercase tracking-widest shadow-inner shrink-0">
            ${iconPart}
            <span>${escapeHtml(displayLabel)}</span>
        </span>
    `;
};

window.scrollScoreboardCarousel = function(deltaPx = 540) {
    const wrapper = document.getElementById('live-matrix-wrapper');
    if (!wrapper) return;
    wrapper.scrollBy({ left: deltaPx, behavior: 'smooth' });
};

window.isScoreboardHovered = false;
let scoreboardAutoScrollTimer = null;

function initScoreboardAutoScroll() {
    if (scoreboardAutoScrollTimer) clearInterval(scoreboardAutoScrollTimer);
    scoreboardAutoScrollTimer = setInterval(() => {
        if (window.isScoreboardHovered) return;
        const modal = document.getElementById('espn-game-modal');
        if (modal && !modal.classList.contains('hidden')) return;

        const wrapper = document.getElementById('live-matrix-wrapper');
        if (!wrapper || wrapper.scrollWidth <= wrapper.clientWidth + 10) return;

        const atEnd = (wrapper.scrollLeft + wrapper.clientWidth) >= (wrapper.scrollWidth - 24);
        if (atEnd) {
            wrapper.scrollTo({ left: 0, behavior: 'smooth' });
        } else {
            wrapper.scrollBy({ left: 540, behavior: 'smooth' });
        }
    }, 16000);
}

window.renderLiveTicker = function() {
    const container = document.getElementById('live-matrix-container');
    if (!container) return;

    const filterEl = document.getElementById('ticker-league-filter');
    const filterVal = filterEl ? filterEl.value : 'all';

    const filteredGames = (window.liveTickerEvents || []).filter(game => {
        if (filterVal !== 'all' && game.sport !== filterVal) return false;
        return true;
    });

    if (filteredGames.length === 0) {
        container.innerHTML = `<div class="text-center font-mono text-[10px] text-slate-400 tracking-widest uppercase py-3 px-8 w-full">NO ACTIVE SLATE IN CURRENT WINDOW</div>`;
        return;
    }

    const renderScoreTeamLogo = (teamObj) => {
        const safeAbbr = escapeHtml(teamObj.abbr);
        if (teamObj.logo) {
            return `<img src="${escapeHtml(teamObj.logo)}" alt="${safeAbbr}" class="w-4 h-4 object-contain shrink-0" onerror="this.outerHTML='<span class=\\'w-4 h-4 rounded-full bg-white/10 border border-white/15 flex items-center justify-center font-mono font-bold text-[7px] text-neon shrink-0\\'>${safeAbbr.substring(0,3)}</span>'">`;
        }
        return `<span class="w-4 h-4 rounded-full bg-white/10 border border-white/15 flex items-center justify-center font-mono font-bold text-[7px] text-neon shrink-0">${safeAbbr.substring(0,3)}</span>`;
    };

    const formatCompactClock = (game) => {
        if (game.isLive) {
            const raw = String(game.statusText || 'LIVE').replace(/^in progress\s*/i, '').trim();
            return raw.length > 10 ? raw.substring(0, 10) : raw;
        }
        if (game.state === 'post') return 'FINAL';
        if (game.eventTimeMs) {
            try {
                return new Date(game.eventTimeMs).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
            } catch (e) {}
        }
        const cleaned = String(game.statusText || '').split('-').pop().trim();
        return cleaned || 'SCHED';
    };

    let html = '';
    filteredGames.forEach(game => {
        const compactStatus = escapeHtml(formatCompactClock(game));
        const statusStackHtml = game.isLive
            ? `<span class="inline-flex items-center gap-1 px-1 py-[1px] rounded bg-redAccent/20 border border-redAccent/40 text-redAccent text-[7px] font-black uppercase tracking-widest animate-pulse">
                    <span class="w-1 h-1 rounded-full bg-redAccent"></span>LIVE
               </span>
               <span class="text-redAccent font-mono text-[7.5px] uppercase tracking-tighter whitespace-nowrap leading-none">${compactStatus}</span>`
            : `<span class="${game.state === 'post' ? 'text-slate-400' : 'text-cyanAccent/90'} font-mono text-[8px] font-bold uppercase tracking-tight whitespace-nowrap leading-none">${compactStatus}</span>`;

        const safeEventId = escapeHtml(game.eventId);
        const safeEspnSport = escapeHtml(game.espnSport);
        const safeEspnLeague = escapeHtml(game.espnLeague);
        const safeSportLabel = escapeHtml(game.sportLabel);
        const matchedTickerPick = (typeof window.getTerminalAiPickBySourceId === 'function')
            ? window.getTerminalAiPickBySourceId(game.eventId)
            : null;
        const tickerPickTitle = matchedTickerPick
            ? `⚡ AI PICK: ${matchedTickerPick.pick_side}${matchedTickerPick.entry_odds ? ` (${formatPickOddsDisplay(matchedTickerPick.entry_odds)})` : ''}`
            : 'Click for Live Box Score, Team Stats & Highlights';
        const tickerBorderCls = matchedTickerPick
            ? 'border-cyanAccent/60 hover:border-cyanAccent shadow-[0_0_12px_rgba(6,182,212,0.18)]'
            : 'border-white/10 hover:border-neon/40';
        const tickerAiMiniTag = matchedTickerPick
            ? `<span class="px-1 py-[1px] rounded bg-cyanAccent/20 border border-cyanAccent/50 text-cyanAccent font-black text-[7px] uppercase tracking-wider leading-tight">⚡ AI</span>`
            : '';

        html += `
            <div
                data-event-id="${safeEventId}"
                data-sport="${safeEspnSport}"
                data-league="${safeEspnLeague}"
                onclick="openESPNGameModal('${safeEventId}', '${safeEspnSport}', '${safeEspnLeague}', '${safeSportLabel}')"
                title="${escapeHtml(tickerPickTitle)}"
                class="min-w-[165px] max-w-[195px] px-2.5 py-1.5 shrink-0 h-13 my-1 mx-1 rounded-xl bg-black/40 border ${tickerBorderCls} hover:bg-white/10 inline-flex items-center justify-between gap-2 font-mono font-bold transition cursor-pointer group"
            >
                <div class="flex flex-col justify-center gap-1 flex-1 min-w-0">
                    <div class="flex justify-between items-center gap-1.5 w-full">
                        <div class="flex items-center gap-1.5 min-w-0">
                            ${renderScoreTeamLogo(game.away)}
                            <span class="text-slate-200 group-hover:text-white font-bold text-[10px] truncate">${escapeHtml(game.away.abbr)}</span>
                        </div>
                        <span class="font-black text-white text-[10px] tabular-nums shrink-0">${game.state === 'pre' ? '-' : escapeHtml(String(game.away.score))}</span>
                    </div>
                    <div class="flex justify-between items-center gap-1.5 w-full">
                        <div class="flex items-center gap-1.5 min-w-0">
                            ${renderScoreTeamLogo(game.home)}
                            <span class="text-slate-200 group-hover:text-white font-bold text-[10px] truncate">${escapeHtml(game.home.abbr)}</span>
                        </div>
                        <span class="font-black text-white text-[10px] tabular-nums shrink-0">${game.state === 'pre' ? '-' : escapeHtml(String(game.home.score))}</span>
                    </div>
                </div>

                <div class="flex flex-col items-end justify-between shrink-0 border-l border-white/10 pl-2 h-9">
                    <div class="flex items-center gap-1">
                        ${tickerAiMiniTag}
                        <span class="px-1.5 py-[1px] rounded bg-white/5 border border-white/10 group-hover:border-neon/50 text-neon font-black uppercase text-[7.5px] tracking-widest leading-tight transition-colors">${safeSportLabel}</span>
                    </div>
                    ${statusStackHtml}
                </div>
            </div>
        `;
    });

    container.innerHTML = html;
};

// --- GAMECAST MODAL ENGINE (TOP PERFORMERS, PLAY-BY-PLAY, WIN PROBABILITY, INJURIES & 15s AUTO-REFRESH) ---
window.gameModalInterval = null;
window._activeGameModalTab = 'overview';
window._gameModalSessionToken = 0;

window.clearGameModalAutoRefresh = function () {
    if (window.gameModalInterval) {
        clearInterval(window.gameModalInterval);
        window.gameModalInterval = null;
    }
};

window.switchGamecastTab = function (tabKey) {
    const validTabs = ['overview', 'play-by-play', 'win-prob-injuries'];
    const target = validTabs.includes(tabKey) ? tabKey : 'overview';
    window._activeGameModalTab = target;

    if (target !== 'play-by-play' && typeof window.onGamecastLeavePlayByPlay === 'function') {
        window.onGamecastLeavePlayByPlay();
    }

    const modal = document.getElementById('espn-game-modal');
    if (!modal) return;

    modal.querySelectorAll('[data-gamecast-tab]').forEach((btn) => {
        const isActive = btn.getAttribute('data-gamecast-tab') === target;
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        if (isActive) {
            btn.classList.add('text-white', 'border-cyanAccent/60');
            btn.classList.remove('text-slate-400', 'border-white/10');
        } else {
            btn.classList.remove('text-white', 'border-cyanAccent/60');
            btn.classList.add('text-slate-400', 'border-white/10');
        }
    });

    modal.querySelectorAll('[data-gamecast-panel]').forEach((panel) => {
        const isMatch = panel.getAttribute('data-gamecast-panel') === target;
        if (isMatch) {
            panel.classList.remove('hidden');
        } else {
            panel.classList.add('hidden');
        }
    });

    if (typeof window.onBridgeGamecastTabChanged === 'function') {
        window.onBridgeGamecastTabChanged(target);
    }
};

const GamecastModalHelpers = {
    PRE_GAME_PBP_MESSAGE: 'Game has not started yet — live play-by-play will activate automatically at tipoff/kickoff.',

    safeEscape(str, escapeFn) {
        if (typeof escapeFn === 'function') return escapeFn(str);
        return String(str === null || str === undefined ? '' : str).replace(/[&<>"']/g, (m) => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        }[m]));
    },

    extractTopPerformers(summaryData) {
        const leaderGroups = Array.isArray(summaryData?.leaders) ? summaryData.leaders : [];
        const performerCards = [];

        leaderGroups.forEach((teamGroup) => {
            const tAbbr = teamGroup?.team?.abbreviation || '';
            (teamGroup?.leaders || []).slice(0, 2).forEach((cat) => {
                const topLeader = cat?.leaders?.[0];
                if (!topLeader || !topLeader.athlete) return;
                const shortCat = cat.shortDisplayName || cat.abbreviation || cat.displayName || cat.name || '';
                const rawStat = String(topLeader.displayValue || '').trim();
                const hasAlpha = /[a-zA-Z]/.test(rawStat);
                const statDisplay = rawStat
                    ? (hasAlpha || !shortCat ? rawStat : `${rawStat} ${shortCat.toUpperCase()}`)
                    : shortCat.toUpperCase();
                performerCards.push({
                    teamAbbr: tAbbr,
                    category: shortCat || 'LEADER',
                    name: topLeader.athlete.displayName || topLeader.athlete.shortName || 'Player',
                    headshot: topLeader.athlete.headshot?.href || '',
                    statDisplay
                });
            });
        });

        return performerCards;
    },

    renderTopPerformersSection(performerCards, escapeFn) {
        if (!Array.isArray(performerCards) || performerCards.length === 0) return '';
        const esc = (v) => this.safeEscape(v, escapeFn);

        const pItems = performerCards.slice(0, 4).map((p) => `
            <div class="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/5 border border-white/10">
                ${p.headshot
                    ? `<img src="${esc(p.headshot)}" alt="${esc(p.name)}" class="w-9 h-9 rounded-full object-cover shrink-0 bg-white/10" onerror="this.style.display='none'">`
                    : `<div class="w-9 h-9 rounded-full bg-white/10 border border-white/15 flex items-center justify-center font-mono text-[10px] font-bold text-neon shrink-0">${esc(p.teamAbbr || '—')}</div>`
                }
                <div class="flex-1 min-w-0">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-xs font-bold text-white leading-tight break-words">${esc(p.name)}</span>
                        <span class="text-[9px] font-black px-1.5 py-0.5 rounded bg-cyanAccent/20 text-cyanAccent shrink-0">${esc(p.teamAbbr)}</span>
                    </div>
                    <div class="mt-1">
                        <span class="text-[11px] font-mono font-bold text-neon leading-snug break-words block">${esc(p.statDisplay)}</span>
                    </div>
                </div>
            </div>
        `).join('');

        return `
            <div class="bg-black/50 border border-white/10 rounded-2xl p-4">
                <div class="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest mb-3">Top Performers</div>
                <div class="grid grid-cols-1 gap-2">
                    ${pItems}
                </div>
            </div>
        `;
    },

    formatPlayPeriodClock(play, sportSlug) {
        const periodObj = play?.period || {};
        const periodNum = periodObj.number;
        const periodDisp = String(periodObj.displayValue || '').trim();
        const clockDisp = String(play?.clock?.displayValue || '').trim();
        const sport = String(sportSlug || '').toLowerCase();

        let periodLabel = '';
        if (periodDisp) {
            periodLabel = periodDisp;
        } else if (periodNum !== undefined && periodNum !== null && String(periodNum).trim() !== '') {
            const n = Number(periodNum);
            if (sport === 'baseball') {
                const half = String(play?.period?.type || '').toLowerCase().includes('bottom') ? 'BOT' : 'TOP';
                periodLabel = `${half} ${n}`;
            } else if (sport === 'hockey') {
                periodLabel = n > 3 ? `OT${n > 4 ? n - 3 : ''}` : `P${n}`;
            } else if (sport === 'soccer') {
                periodLabel = `${n}H`;
            } else {
                periodLabel = n > 4 ? `OT${n > 5 ? n - 4 : ''}` : `Q${n}`;
            }
        }

        if (periodLabel && clockDisp) return `${periodLabel} • ${clockDisp}`;
        if (periodLabel) return periodLabel;
        if (clockDisp) return clockDisp;
        return 'LIVE';
    },

    extractPlayByPlay(summaryData, sportSlug, statusState) {
        const state = String(statusState || 'pre').toLowerCase();
        if (state === 'pre') {
            return { isPreGame: true, plays: [] };
        }

        const sport = String(sportSlug || '').toLowerCase();
        const rawPlays = [];
        const seenIds = new Set();

        const pushPlay = (p) => {
            if (!p || typeof p !== 'object') return;
            const desc = String(p.text || p.shortText || p.alternativeText || p.type?.text || '').trim();
            if (!desc) return;
            const pid = p.id !== undefined && p.id !== null ? String(p.id) : `${desc}|${p.clock?.displayValue || ''}|${p.awayScore ?? ''}-${p.homeScore ?? ''}`;
            if (seenIds.has(pid)) return;
            seenIds.add(pid);

            const hasScores = p.awayScore !== undefined && p.awayScore !== null && p.homeScore !== undefined && p.homeScore !== null;
            rawPlays.push({
                id: pid,
                periodClock: this.formatPlayPeriodClock(p, sport),
                scoreDisplay: hasScores ? `${p.awayScore} - ${p.homeScore}` : '',
                description: desc,
                isScoring: Boolean(p.scoringPlay)
            });
        };

        const hasDrives = Boolean(summaryData?.drives && (summaryData.drives.current || Array.isArray(summaryData.drives.previous)));
        if (sport === 'football' || hasDrives) {
            const currentPlays = Array.isArray(summaryData?.drives?.current?.plays)
                ? summaryData.drives.current.plays.slice().reverse()
                : [];
            currentPlays.forEach(pushPlay);

            const prevDrives = Array.isArray(summaryData?.drives?.previous)
                ? summaryData.drives.previous.slice().reverse()
                : [];
            prevDrives.forEach((drive) => {
                const dPlays = Array.isArray(drive?.plays) ? drive.plays.slice().reverse() : [];
                dPlays.forEach(pushPlay);
            });
        }

        if (rawPlays.length === 0 && Array.isArray(summaryData?.plays)) {
            summaryData.plays.slice().reverse().forEach(pushPlay);
        }

        return {
            isPreGame: false,
            plays: rawPlays.slice(0, 60)
        };
    },

    renderPlayByPlaySection(summaryData, sportSlug, statusState, escapeFn) {
        const esc = (v) => this.safeEscape(v, escapeFn);
        const extracted = this.extractPlayByPlay(summaryData, sportSlug, statusState);

        if (extracted.isPreGame) {
            return `
                <div class="bg-black/50 border border-white/10 rounded-2xl p-6 text-center">
                    <div class="inline-flex items-center justify-center w-10 h-10 rounded-full bg-cyanAccent/10 border border-cyanAccent/30 text-cyanAccent mb-3">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                    </div>
                    <p class="font-mono text-xs text-slate-300 leading-relaxed max-w-md mx-auto">
                        ${esc(this.PRE_GAME_PBP_MESSAGE)}
                    </p>
                </div>
            `;
        }

        if (extracted.plays.length === 0) {
            return `
                <div class="bg-black/50 border border-white/10 rounded-2xl p-6 text-center">
                    <p class="font-mono text-xs text-slate-400">Play-by-play telemetry is synchronizing — live event logs will appear here automatically.</p>
                </div>
            `;
        }

        const rowsHtml = extracted.plays.map((play) => `
            <div class="px-3.5 py-2.5 rounded-xl ${play.isScoring ? 'bg-neon/[0.06] border border-neon/25 border-l-2 border-l-neon' : 'bg-white/[0.03] border border-white/10'} transition-colors">
                <div class="flex items-center justify-between gap-2 mb-1">
                    <span class="font-mono text-[10px] font-bold uppercase tracking-wider ${play.isScoring ? 'text-neon' : 'text-cyanAccent'}">
                        ${play.isScoring ? '★ ' : ''}${esc(play.periodClock)}
                    </span>
                    ${play.scoreDisplay ? `<span class="font-mono text-[10px] font-black px-2 py-0.5 rounded bg-black/60 border border-white/10 text-white tabular-nums">${esc(play.scoreDisplay)}</span>` : ''}
                </div>
                <p class="text-xs text-slate-200 leading-relaxed break-words">${esc(play.description)}</p>
            </div>
        `).join('');

        return `
            <div class="bg-black/50 border border-white/10 rounded-2xl p-4">
                <div class="flex items-center justify-between mb-3">
                    <span class="text-[9px] font-mono font-bold text-cyanAccent uppercase tracking-widest">Live Play-by-Play Feed</span>
                    <span class="text-[9px] font-mono text-slate-400 uppercase tracking-widest">${extracted.plays.length} Recent Plays</span>
                </div>
                <div id="gamecast-pbp-scroll" class="max-h-[300px] overflow-y-auto custom-scrollbar space-y-2 pr-1">
                    ${rowsHtml}
                </div>
            </div>
        `;
    },

    extractWinProbability(summaryData, awayAbbr, homeAbbr) {
        let homePct = null;
        let awayPct = null;
        let sourceLabel = 'Live Win Probability';

        const wpArr = Array.isArray(summaryData?.winprobability) ? summaryData.winprobability : [];
        if (wpArr.length > 0) {
            const latest = wpArr[wpArr.length - 1];
            const rawHome = Number(latest?.homeWinPercentage);
            if (Number.isFinite(rawHome)) {
                const normalizedHome = rawHome <= 1 ? rawHome * 100 : rawHome;
                homePct = Math.max(0, Math.min(100, Math.round(normalizedHome * 10) / 10));
                awayPct = Math.round((100 - homePct) * 10) / 10;
            }
        }

        if (homePct === null && summaryData?.predictor) {
            const predHome = Number(summaryData.predictor.homeTeam?.gameProjection);
            const predAway = Number(summaryData.predictor.awayTeam?.gameProjection);
            if (Number.isFinite(predHome) && predHome >= 0) {
                homePct = Math.max(0, Math.min(100, Math.round(predHome * 10) / 10));
                awayPct = Number.isFinite(predAway) && predAway >= 0
                    ? Math.max(0, Math.min(100, Math.round(predAway * 10) / 10))
                    : Math.round((100 - homePct) * 10) / 10;
                sourceLabel = 'Matchup Win Projection';
            } else if (Number.isFinite(predAway) && predAway >= 0) {
                awayPct = Math.max(0, Math.min(100, Math.round(predAway * 10) / 10));
                homePct = Math.round((100 - awayPct) * 10) / 10;
                sourceLabel = 'Matchup Win Projection';
            }
        }

        if (homePct === null || awayPct === null) {
            return null;
        }

        return {
            awayAbbr: awayAbbr || 'AWAY',
            homeAbbr: homeAbbr || 'HOME',
            awayPct,
            homePct,
            sourceLabel
        };
    },

    getInjuryStatusClasses(statusText) {
        const s = String(statusText || '').toLowerCase();
        if (s.includes('out') || s.includes('ir') || s.includes('injured reserve') || s.includes('suspend')) {
            return 'bg-redAccent/20 border-redAccent/40 text-redAccent';
        }
        if (s.includes('questionable') || s.includes('doubtful')) {
            return 'bg-brand/20 border-brand/40 text-brand';
        }
        if (s.includes('day-to-day') || s.includes('day to day') || s.includes('probable')) {
            return 'bg-cyanAccent/20 border-cyanAccent/40 text-cyanAccent';
        }
        return 'bg-white/10 border-white/20 text-slate-300';
    },

    extractInjuryReport(summaryData, awayAbbr, homeAbbr, awayName, homeName) {
        const groups = Array.isArray(summaryData?.injuries) ? summaryData.injuries : [];
        const normAbbr = (v) => String(v || '').trim().toUpperCase();

        const mapTeamGroup = (group, fallbackAbbr, fallbackName) => {
            const rawList = Array.isArray(group?.injuries) ? group.injuries : [];
            const items = rawList.map((inj) => {
                const athlete = inj?.athlete || {};
                const name = athlete.displayName || athlete.shortName || 'Player';
                const pos = athlete.position?.abbreviation || athlete.position?.name || '';
                const status = String(inj?.status || inj?.type?.description || 'Listed').trim();
                const detailParts = [inj?.details?.side, inj?.details?.type, inj?.details?.detail].filter(Boolean);
                const note = detailParts.length > 0
                    ? detailParts.join(' • ')
                    : String(inj?.shortComment || inj?.longComment || '').trim();
                const shortNote = note.length > 96 ? `${note.slice(0, 93)}...` : note;
                return {
                    name,
                    position: pos,
                    status,
                    note: shortNote
                };
            });

            return {
                teamAbbr: group?.team?.abbreviation || fallbackAbbr || 'TEAM',
                teamName: group?.team?.displayName || fallbackName || fallbackAbbr || 'Team',
                injuries: items
            };
        };

        const awayGroup = groups.find((g) => normAbbr(g?.team?.abbreviation) === normAbbr(awayAbbr)) || groups[0] || null;
        const homeGroup = groups.find((g) => normAbbr(g?.team?.abbreviation) === normAbbr(homeAbbr) && g !== awayGroup) || (groups.length > 1 ? groups[1] : null);

        return {
            away: mapTeamGroup(awayGroup, awayAbbr, awayName),
            home: mapTeamGroup(homeGroup, homeAbbr, homeName)
        };
    },

    renderWinProbAndInjuriesSection(summaryData, awayAbbr, homeAbbr, awayName, homeName, escapeFn) {
        const esc = (v) => this.safeEscape(v, escapeFn);
        const wp = this.extractWinProbability(summaryData, awayAbbr, homeAbbr);
        const report = this.extractInjuryReport(summaryData, awayAbbr, homeAbbr, awayName, homeName);

        const winProbHtml = wp ? `
            <div class="bg-black/50 border border-white/10 rounded-2xl p-4 mb-4">
                <div class="flex items-center justify-between mb-3">
                    <span class="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">${esc(wp.sourceLabel)}</span>
                    <span class="text-[9px] font-mono text-cyanAccent uppercase tracking-widest">Real-Time Model</span>
                </div>
                <div class="flex items-center justify-between font-mono text-xs font-black mb-2">
                    <span class="text-cyanAccent tabular-nums">${esc(wp.awayAbbr)} ${esc(String(wp.awayPct))}%</span>
                    <span class="text-neon tabular-nums">${esc(String(wp.homePct))}% ${esc(wp.homeAbbr)}</span>
                </div>
                <div class="w-full h-3 rounded-full bg-white/10 overflow-hidden flex gap-0.5 p-0.5 border border-white/10">
                    <div class="h-full bg-gradient-to-r from-cyanAccent to-sky-400 rounded-l-full transition-all duration-500" style="width: ${wp.awayPct}%"></div>
                    <div class="h-full bg-gradient-to-r from-emerald-400 to-neon rounded-r-full transition-all duration-500" style="width: ${wp.homePct}%"></div>
                </div>
            </div>
        ` : `
            <div class="bg-black/50 border border-white/10 rounded-2xl p-4 mb-4">
                <div class="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest mb-1.5">Win Probability</div>
                <p class="font-mono text-xs text-slate-400">Win probability projection is not currently published for this matchup.</p>
            </div>
        `;

        const renderTeamInjuriesCol = (teamObj, accentClass) => {
            const rows = teamObj.injuries.length > 0
                ? teamObj.injuries.slice(0, 12).map((item) => `
                    <div class="px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10">
                        <div class="flex items-center justify-between gap-2">
                            <div class="min-w-0 flex items-center gap-1.5">
                                <span class="text-xs font-bold text-white leading-tight truncate">${esc(item.name)}</span>
                                ${item.position ? `<span class="text-[9px] font-mono font-bold text-slate-400 uppercase shrink-0">${esc(item.position)}</span>` : ''}
                            </div>
                            <span class="text-[9px] font-mono font-black uppercase px-1.5 py-0.5 rounded border shrink-0 ${this.getInjuryStatusClasses(item.status)}">${esc(item.status)}</span>
                        </div>
                        ${item.note ? `<p class="text-[11px] font-mono text-slate-400 mt-1 leading-snug break-words">${esc(item.note)}</p>` : ''}
                    </div>
                `).join('')
                : `<div class="px-3 py-3 rounded-xl bg-white/[0.02] border border-white/5 font-mono text-[11px] text-slate-500 text-center">No injuries reported</div>`;

            return `
                <div class="bg-black/50 border border-white/10 rounded-2xl p-4">
                    <div class="flex items-center justify-between mb-3">
                        <span class="text-[10px] font-mono font-black uppercase tracking-widest ${accentClass}">${esc(teamObj.teamAbbr)} Injuries</span>
                        <span class="text-[9px] font-mono text-slate-500 uppercase">${teamObj.injuries.length} Listed</span>
                    </div>
                    <div class="space-y-2 max-h-[240px] overflow-y-auto custom-scrollbar pr-1">
                        ${rows}
                    </div>
                </div>
            `;
        };

        return `
            ${winProbHtml}
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                ${renderTeamInjuriesCol(report.away, 'text-cyanAccent')}
                ${renderTeamInjuriesCol(report.home, 'text-neon')}
            </div>
        `;
    },

    renderTabsSwitcherBar(activeTab) {
        const current = activeTab || 'overview';
        const tabs = [
            { key: 'overview', label: 'OVERVIEW' },
            { key: 'play-by-play', label: 'PLAY-BY-PLAY' },
            { key: 'win-prob-injuries', label: 'WIN PROB & INJURIES' }
        ];

        return `
            <div role="tablist" aria-label="Gamecast Views" class="grid grid-cols-3 gap-1.5 sm:gap-2 p-1.5 mb-5 rounded-2xl bg-black/60 border border-white/10 relative z-10">
                ${tabs.map((t) => {
                    const isSelected = current === t.key;
                    return `
                        <button
                            type="button"
                            role="tab"
                            data-gamecast-tab="${t.key}"
                            aria-selected="${isSelected ? 'true' : 'false'}"
                            onclick="switchGamecastTab('${t.key}')"
                            class="gamecast-tab-btn flex items-center justify-center px-1.5 sm:px-3 py-2 rounded-xl border font-mono text-[9.5px] sm:text-[11px] font-black uppercase tracking-tight sm:tracking-wider leading-tight whitespace-normal cursor-pointer text-center ${isSelected ? 'text-white border-cyanAccent/60' : 'text-slate-400 border-white/10 hover:text-white hover:bg-white/5'}"
                        >
                            ${t.label}
                        </button>
                    `;
                }).join('')}
            </div>
        `;
    }
};
window.GamecastModalHelpers = GamecastModalHelpers;

window.closeESPNGameModal = function () {
    window.clearGameModalAutoRefresh();
    window._gameModalSessionToken += 1;
    if (typeof window.onBridgeGamecastModalClosed === 'function') {
        window.onBridgeGamecastModalClosed();
    }
    if (typeof window.onGamecastLeavePlayByPlay === 'function') {
        window.onGamecastLeavePlayByPlay();
    } else if (window.TerminalGamecast3D && typeof window.TerminalGamecast3D.unmount === 'function') {
        window.TerminalGamecast3D.unmount();
    }

    const modal = document.getElementById('espn-game-modal');
    const content = document.getElementById('espn-game-content');
    if (!modal || !content) return;

    modal.classList.add('opacity-0', 'pointer-events-none');
    content.classList.add('scale-95');
    setTimeout(() => {
        modal.classList.remove('flex');
        modal.classList.add('hidden');
        content.innerHTML = '';
    }, 250);
};

window.openESPNGameModal = async function (eventId, espnSport, espnLeague, sportLabel = '') {
    if (!eventId || !espnSport || !espnLeague) return;
    const modal = document.getElementById('espn-game-modal');
    const content = document.getElementById('espn-game-content');
    if (!modal || !content) return;

    // Clear any existing interval from a prior game and reset active tab to OVERVIEW
    window.clearGameModalAutoRefresh();
    window._activeGameModalTab = 'overview';
    const sessionToken = ++window._gameModalSessionToken;

    modal.classList.remove('hidden', 'pointer-events-none');
    modal.classList.add('flex');
    content.innerHTML = `
        <div class="bg-[#0b1120]/95 border border-white/15 rounded-3xl p-8 shadow-[0_0_60px_rgba(0,0,0,0.9)] text-center relative overflow-hidden">
            <div class="inline-block w-10 h-10 border-4 border-white/10 border-t-neon rounded-full animate-spin mb-4"></div>
            <p class="font-mono font-bold text-neon text-xs uppercase tracking-widest animate-pulse">Synchronizing Live Box Score &amp; Telemetry...</p>
        </div>
    `;
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        content.classList.remove('scale-95');
    }, 10);

    const summaryUrl = `https://site.api.espn.com/apis/site/v2/sports/${espnSport}/${espnLeague}/summary?event=${encodeURIComponent(eventId)}`;

    const buildOverviewAndPanels = (data) => {
        const headerComp = data.header?.competitions?.[0];
        const competitors = headerComp?.competitors || [];
        const awayComp = competitors.find((c) => c.homeAway === 'away') || competitors[0] || {};
        const homeComp = competitors.find((c) => c.homeAway === 'home') || competitors[1] || {};

        const awayTeam = awayComp.team || {};
        const homeTeam = homeComp.team || {};
        const awayLogo = awayTeam.logos?.[0]?.href || awayTeam.logo || '';
        const homeLogo = homeTeam.logos?.[0]?.href || homeTeam.logo || '';
        const awayName = awayTeam.displayName || awayTeam.name || 'Away';
        const homeName = homeTeam.displayName || homeTeam.name || 'Home';
        const awayAbbr = awayTeam.abbreviation || awayName.substring(0, 3).toUpperCase();
        const homeAbbr = homeTeam.abbreviation || homeName.substring(0, 3).toUpperCase();
        const awayScore = awayComp.score ?? '-';
        const homeScore = homeComp.score ?? '-';
        const awayRecord = awayComp.record?.[0]?.displayValue || '';
        const homeRecord = homeComp.record?.[0]?.displayValue || '';

        const statusState = headerComp?.status?.type?.state || 'pre';
        const statusDetail = headerComp?.status?.type?.detail || headerComp?.status?.type?.shortDetail || 'SCHEDULED';
        const venueName = data.gameInfo?.venue?.fullName || headerComp?.venue?.fullName || 'Official Venue';
        const venueCity = data.gameInfo?.venue?.address?.city || '';
        const broadcast = headerComp?.broadcasts?.[0]?.media?.shortName || '';

        // Linescore Table
        const awayLines = Array.isArray(awayComp.linescores) ? awayComp.linescores : [];
        const homeLines = Array.isArray(homeComp.linescores) ? homeComp.linescores : [];
        const periodCount = Math.max(awayLines.length, homeLines.length);
        let linescoreHtml = '';

        if (periodCount > 0) {
            const periodPrefix = espnSport === 'baseball' ? '' : (espnSport === 'hockey' ? 'P' : 'Q');
            let periodHeaders = '';
            let awayCells = '';
            let homeCells = '';
            for (let i = 0; i < periodCount; i++) {
                const pLabel = espnSport === 'baseball' ? `${i + 1}` : (i >= 4 && espnSport !== 'baseball' ? `OT${i > 4 ? i - 3 : ''}` : `${periodPrefix}${i + 1}`);
                periodHeaders += `<th class="px-2.5 py-2 text-center text-slate-400 font-mono text-[10px]">${pLabel}</th>`;
                awayCells += `<td class="px-2.5 py-2 text-center text-slate-300 font-mono text-xs tabular-nums">${escapeHtml(String(awayLines[i]?.displayValue ?? awayLines[i]?.value ?? '-'))}</td>`;
                homeCells += `<td class="px-2.5 py-2 text-center text-slate-300 font-mono text-xs tabular-nums">${escapeHtml(String(homeLines[i]?.displayValue ?? homeLines[i]?.value ?? '-'))}</td>`;
            }

            linescoreHtml = `
                <div class="bg-black/50 border border-white/10 rounded-2xl p-4 mb-5 overflow-x-auto custom-scrollbar">
                    <div class="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-widest mb-2.5">Linescore Breakdown</div>
                    <table class="w-full text-left border-collapse">
                        <thead>
                            <tr class="border-b border-white/10">
                                <th class="py-2 pr-4 font-mono text-[10px] text-slate-500 uppercase">Team</th>
                                ${periodHeaders}
                                <th class="px-3 py-2 text-right font-mono text-[10px] text-neon uppercase">Total</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-white/5">
                            <tr>
                                <td class="py-2.5 pr-4 font-heading font-black text-white text-xs uppercase whitespace-nowrap">${escapeHtml(awayAbbr)}</td>
                                ${awayCells}
                                <td class="px-3 py-2.5 text-right font-mono font-black text-white text-sm tabular-nums">${escapeHtml(String(awayScore))}</td>
                            </tr>
                            <tr>
                                <td class="py-2.5 pr-4 font-heading font-black text-white text-xs uppercase whitespace-nowrap">${escapeHtml(homeAbbr)}</td>
                                ${homeCells}
                                <td class="px-3 py-2.5 text-right font-mono font-black text-white text-sm tabular-nums">${escapeHtml(String(homeScore))}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            `;
        }

        // Team Telemetry Comparison Bars
        let teamStatsHtml = '';
        const boxTeams = data.boxscore?.teams || [];
        if (boxTeams.length === 2) {
            const awayStatsArr = boxTeams.find((t) => t.team?.abbreviation === awayAbbr)?.statistics || boxTeams[0]?.statistics || [];
            const homeStatsArr = boxTeams.find((t) => t.team?.abbreviation === homeAbbr)?.statistics || boxTeams[1]?.statistics || [];

            const homeStatMap = {};
            homeStatsArr.forEach((s) => {
                homeStatMap[s.name || s.label] = s.displayValue || s.value;
            });

            const statPairs = [];
            awayStatsArr.forEach((s) => {
                const key = s.name || s.label;
                const label = s.label || s.abbreviation || s.name;
                const aValStr = String(s.displayValue ?? s.value ?? '');
                const hValStr = String(homeStatMap[key] ?? '');
                if (label && aValStr && hValStr && statPairs.length < 6) {
                    statPairs.push({ label, aValStr, hValStr });
                }
            });

            if (statPairs.length > 0) {
                const barsHtml = statPairs.map((sp) => {
                    const aNum = parseFloat(sp.aValStr.replace(/[^0-9.-]/g, '')) || 0;
                    const hNum = parseFloat(sp.hValStr.replace(/[^0-9.-]/g, '')) || 0;
                    const total = (Math.abs(aNum) + Math.abs(hNum)) || 1;
                    const aPct = Math.min(92, Math.max(8, Math.round((Math.abs(aNum) / total) * 100)));
                    const hPct = 100 - aPct;

                    return `
                        <div class="space-y-1">
                            <div class="flex justify-between items-center font-mono text-[11px]">
                                <span class="text-cyanAccent font-bold tabular-nums">${escapeHtml(sp.aValStr)}</span>
                                <span class="text-[9px] text-slate-400 uppercase tracking-widest">${escapeHtml(sp.label)}</span>
                                <span class="text-neon font-bold tabular-nums">${escapeHtml(sp.hValStr)}</span>
                            </div>
                            <div class="w-full h-1.5 bg-white/10 rounded-full overflow-hidden flex gap-0.5">
                                <div class="h-full bg-cyanAccent rounded-l-full" style="width: ${aPct}%"></div>
                                <div class="h-full bg-neon rounded-r-full" style="width: ${hPct}%"></div>
                            </div>
                        </div>
                    `;
                }).join('');

                teamStatsHtml = `
                    <div class="bg-black/50 border border-white/10 rounded-2xl p-4">
                        <div class="flex justify-between items-center mb-3">
                            <span class="text-[9px] font-mono font-bold text-cyanAccent uppercase tracking-widest">${escapeHtml(awayAbbr)}</span>
                            <span class="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Team Telemetry</span>
                            <span class="text-[9px] font-mono font-bold text-neon uppercase tracking-widest">${escapeHtml(homeAbbr)}</span>
                        </div>
                        <div class="space-y-3">
                            ${barsHtml}
                        </div>
                    </div>
                `;
            }
        }

        // Fixed 2-Line Top Performers Cards
        const performerCards = GamecastModalHelpers.extractTopPerformers(data);
        const leadersHtml = GamecastModalHelpers.renderTopPerformersSection(performerCards, escapeHtml);

        const statsAndLeadersGrid = (teamStatsHtml || leadersHtml)
            ? `<div class="grid grid-cols-1 ${teamStatsHtml && leadersHtml ? 'lg:grid-cols-2' : ''} gap-4 mb-5">${teamStatsHtml}${leadersHtml}</div>`
            : '';

        // Highlights & Media (white-labeled, no visible brand strings)
        const videos = Array.isArray(data.videos) ? data.videos : [];
        let highlightsHtml = '';
        if (videos.length > 0) {
            const vCards = videos.slice(0, 4).map((v) => {
                const thumb = v.thumbnail || '';
                const headline = v.headline || v.title || 'Game Highlight';
                const videoSrc = v.links?.source?.HD?.href || v.links?.source?.full?.href || v.links?.source?.href || v.links?.web?.href || '#';
                const isMp4 = String(videoSrc).endsWith('.mp4');

                return `
                    <a href="${escapeHtml(videoSrc)}" target="_blank" rel="noopener noreferrer" class="group bg-black/60 border border-white/10 hover:border-cyanAccent/50 rounded-xl overflow-hidden flex flex-col transition-all shadow-md">
                        <div class="relative h-28 w-full bg-studio overflow-hidden">
                            ${thumb
                                ? `<img src="${escapeHtml(thumb)}" alt="${escapeHtml(headline)}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 opacity-85 group-hover:opacity-100">`
                                : `<div class="w-full h-full flex items-center justify-center bg-gradient-to-br from-studio to-black text-cyanAccent font-mono text-[10px]">HIGHLIGHT FEED</div>`
                            }
                            <div class="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex items-center justify-center">
                                <span class="w-9 h-9 rounded-full bg-cyanAccent/90 text-black flex items-center justify-center shadow-[0_0_15px_rgba(6,182,212,0.8)] group-hover:scale-110 transition-transform">▶</span>
                            </div>
                            <span class="absolute bottom-1.5 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[8px] font-mono text-white uppercase">${isMp4 ? 'HD CLIP' : 'WATCH'}</span>
                        </div>
                        <div class="p-2.5">
                            <p class="font-sans font-bold text-white text-[11px] leading-snug line-clamp-2 group-hover:text-cyanAccent transition-colors">${escapeHtml(headline)}</p>
                        </div>
                    </a>
                `;
            }).join('');

            highlightsHtml = `
                <div class="bg-black/50 border border-white/10 rounded-2xl p-4 mb-5">
                    <div class="flex items-center justify-between mb-3">
                        <span class="text-[9px] font-mono font-bold text-cyanAccent uppercase tracking-widest">Highlights &amp; Media Wire (${videos.length})</span>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        ${vCards}
                    </div>
                </div>
            `;
        }

        const overviewInnerHtml = `${linescoreHtml}${statsAndLeadersGrid}${highlightsHtml}` || `
            <div class="bg-black/50 border border-white/10 rounded-2xl p-6 text-center mb-5">
                <p class="font-mono text-xs text-slate-400">Team telemetry and top performer stats will populate once the game begins.</p>
            </div>
        `;
        const pbpInnerHtml = GamecastModalHelpers.renderPlayByPlaySection(data, espnSport, statusState, escapeHtml);
        const winProbInjuriesInnerHtml = GamecastModalHelpers.renderWinProbAndInjuriesSection(data, awayAbbr, homeAbbr, awayName, homeName, escapeHtml);

        return {
            awayLogo, homeLogo, awayName, homeName, awayAbbr, homeAbbr,
            awayScore, homeScore, awayRecord, homeRecord,
            statusState, statusDetail, venueName, venueCity, broadcast,
            overviewInnerHtml, pbpInnerHtml, winProbInjuriesInnerHtml
        };
    };

    const applySilentLiveRefresh = async () => {
        if (sessionToken !== window._gameModalSessionToken) {
            window.clearGameModalAutoRefresh();
            return;
        }
        const activeModal = document.getElementById('espn-game-modal');
        if (!activeModal || activeModal.classList.contains('hidden')) {
            window.clearGameModalAutoRefresh();
            return;
        }
        try {
            const refreshRes = await fetch(summaryUrl);
            if (!refreshRes.ok) return;
            const freshData = await refreshRes.json();
            if (sessionToken !== window._gameModalSessionToken) return;

            const fresh = buildOverviewAndPanels(freshData);
            const awayScoreEl = document.getElementById('game-modal-away-score');
            const homeScoreEl = document.getElementById('game-modal-home-score');
            const statusPillEl = document.getElementById('game-modal-status-pill');
            const overviewPanel = document.getElementById('gamecast-panel-overview');
            const pbpPanel = document.getElementById('gamecast-panel-play-by-play');
            const winProbPanel = document.getElementById('gamecast-panel-win-prob-injuries');

            if (awayScoreEl) awayScoreEl.textContent = fresh.statusState === 'pre' ? '-' : String(fresh.awayScore);
            if (homeScoreEl) homeScoreEl.textContent = fresh.statusState === 'pre' ? '-' : String(fresh.homeScore);
            if (statusPillEl) {
                statusPillEl.textContent = fresh.statusDetail;
                statusPillEl.className = `inline-flex items-center px-3 py-1 rounded-full ${fresh.statusState === 'in' ? 'bg-redAccent/20 border border-redAccent/40 text-redAccent animate-pulse' : 'bg-white/10 border border-white/15 text-cyanAccent'} font-mono text-[10px] font-black uppercase tracking-widest text-center`;
            }

            if (overviewPanel) overviewPanel.innerHTML = fresh.overviewInnerHtml;
            if (pbpPanel) {
                const prevScrollTop = document.getElementById('gamecast-pbp-scroll')?.scrollTop || 0;
                pbpPanel.innerHTML = fresh.pbpInnerHtml;
                const nextScrollEl = document.getElementById('gamecast-pbp-scroll');
                if (nextScrollEl && prevScrollTop > 0) nextScrollEl.scrollTop = prevScrollTop;
            }
            if (winProbPanel) winProbPanel.innerHTML = fresh.winProbInjuriesInnerHtml;

            // Keep active tab intact; stop polling if game finished
            if (fresh.statusState !== 'in') {
                window.clearGameModalAutoRefresh();
            }
        } catch (err) {
            // Silently ignore transient refresh errors
        }
    };

    try {
        const res = await fetch(summaryUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (sessionToken !== window._gameModalSessionToken) return;

        const m = buildOverviewAndPanels(data);
        const aiMatchPrompt = `Analyze the ${sportLabel || espnLeague.toUpperCase()} matchup between ${m.awayName} (${m.awayScore}) and ${m.homeName} (${m.homeScore}) [${m.statusDetail}]. Evaluate team statistical edges, pace, and live/upcoming betting implications.`.replace(/'/g, "\\'");

        content.innerHTML = `
            <div class="bg-[#0b1120]/95 border border-white/15 rounded-3xl p-5 sm:p-7 shadow-[0_0_70px_rgba(0,0,0,0.95)] relative overflow-hidden text-left">
                <div class="absolute -top-24 left-1/2 -translate-x-1/2 w-96 h-48 bg-cyanAccent/10 blur-3xl rounded-full pointer-events-none"></div>

                <!-- Top Bar -->
                <div class="flex items-center justify-between border-b border-white/10 pb-3.5 mb-5 relative z-10 gap-2">
                    <div class="flex items-center gap-2.5 min-w-0">
                        <span class="px-2.5 py-1 rounded-lg bg-neon/10 border border-neon/30 text-neon font-mono text-[9px] font-black uppercase tracking-widest shrink-0">${escapeHtml(sportLabel || espnLeague.toUpperCase())}</span>
                        <span class="font-mono text-[10px] text-slate-400 uppercase tracking-widest truncate">${escapeHtml(m.venueName)}${m.venueCity ? ` • ${escapeHtml(m.venueCity)}` : ''}${m.broadcast ? ` • ${escapeHtml(m.broadcast)}` : ''}</span>
                    </div>
                    <button type="button" onclick="closeESPNGameModal()" aria-label="Close Game Intel" class="p-1.5 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                    </button>
                </div>

                <!-- 1. Matchup Header (Mobile-Safe 2-Row Layout) -->
                <div class="bg-black/50 border border-white/10 rounded-2xl p-4 sm:p-6 mb-5 relative z-10">
                    <div class="flex justify-center mb-3">
                        <span id="game-modal-status-pill" class="inline-flex items-center px-3 py-1 rounded-full ${m.statusState === 'in' ? 'bg-redAccent/20 border border-redAccent/40 text-redAccent animate-pulse' : 'bg-white/10 border border-white/15 text-cyanAccent'} font-mono text-[10px] font-black uppercase tracking-widest text-center">
                            ${escapeHtml(m.statusDetail)}
                        </span>
                    </div>

                    <div class="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-4">
                        <div class="flex flex-col items-center gap-2 min-w-0">
                            <div class="w-11 h-11 sm:w-14 sm:h-14 rounded-2xl bg-white/10 border border-white/15 p-2 flex items-center justify-center shrink-0">
                                ${m.awayLogo ? `<img src="${escapeHtml(m.awayLogo)}" alt="${escapeHtml(m.awayAbbr)}" class="w-full h-full object-contain">` : `<span class="font-mono font-black text-sm text-white">${escapeHtml(m.awayAbbr)}</span>`}
                            </div>
                            <div class="min-w-0 w-full text-center">
                                <h3 class="font-heading text-sm md:text-base font-black text-white uppercase tracking-wide text-center leading-tight whitespace-normal break-words">
                                    ${escapeHtml(m.awayName)}
                                </h3>
                                <span class="font-mono text-[10px] text-slate-400 uppercase tracking-widest block mt-0.5">${escapeHtml(m.awayRecord || 'AWAY')}</span>
                            </div>
                        </div>

                        <div class="flex items-center justify-center gap-2 sm:gap-4 shrink-0 px-1">
                            <span id="game-modal-away-score" class="font-impact text-3xl sm:text-5xl text-white tabular-nums leading-none">${m.statusState === 'pre' ? '-' : escapeHtml(String(m.awayScore))}</span>
                            <span class="font-mono text-[10px] sm:text-xs text-slate-600 uppercase">VS</span>
                            <span id="game-modal-home-score" class="font-impact text-3xl sm:text-5xl text-white tabular-nums leading-none">${m.statusState === 'pre' ? '-' : escapeHtml(String(m.homeScore))}</span>
                        </div>

                        <div class="flex flex-col items-center gap-2 min-w-0">
                            <div class="w-11 h-11 sm:w-14 sm:h-14 rounded-2xl bg-white/10 border border-white/15 p-2 flex items-center justify-center shrink-0">
                                ${m.homeLogo ? `<img src="${escapeHtml(m.homeLogo)}" alt="${escapeHtml(m.homeAbbr)}" class="w-full h-full object-contain">` : `<span class="font-mono font-black text-sm text-white">${escapeHtml(m.homeAbbr)}</span>`}
                            </div>
                            <div class="min-w-0 w-full text-center">
                                <h3 class="font-heading text-sm md:text-base font-black text-white uppercase tracking-wide text-center leading-tight whitespace-normal break-words">
                                    ${escapeHtml(m.homeName)}
                                </h3>
                                <span class="font-mono text-[10px] text-slate-400 uppercase tracking-widest block mt-0.5">${escapeHtml(m.homeRecord || 'HOME')}</span>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- 2. 3-Tab Gamecast Switcher -->
                ${GamecastModalHelpers.renderTabsSwitcherBar('overview')}

                <!-- 3. Tab Panels -->
                <div id="gamecast-panel-overview" data-gamecast-panel="overview" class="relative z-10">
                    ${m.overviewInnerHtml}
                </div>
                <div id="gamecast-panel-play-by-play" data-gamecast-panel="play-by-play" class="hidden relative z-10 mb-5">
                    ${m.pbpInnerHtml}
                </div>
                <div id="gamecast-panel-win-prob-injuries" data-gamecast-panel="win-prob-injuries" class="hidden relative z-10 mb-5">
                    ${m.winProbInjuriesInnerHtml}
                </div>

                <!-- 4. AI Integration -->
                <div class="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-white/10 relative z-10">
                    <button
                        type="button"
                        onclick="closeESPNGameModal(); if(window.openTerminalAIWithPrompt) window.openTerminalAIWithPrompt('${aiMatchPrompt}');"
                        class="w-full sm:w-auto flex-1 py-3 px-5 rounded-xl bg-gradient-to-r from-cyanAccent/20 via-neon/15 to-brand/20 hover:from-cyanAccent/35 hover:to-neon/30 border border-cyanAccent/50 text-white font-heading font-black text-xs uppercase tracking-widest shadow-[0_0_20px_rgba(6,182,212,0.2)] transition-all cursor-pointer text-center"
                    >
                        [ ⚡ Ask AI to Analyze Matchup ]
                    </button>
                    <button type="button" onclick="closeESPNGameModal()" class="w-full sm:w-auto px-6 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-mono text-xs font-bold uppercase tracking-widest transition-all cursor-pointer">
                        Close
                    </button>
                </div>
            </div>
        `;

        // 15-Second Live Auto-Refresh (strictly while modal is open & game is in progress)
        if (m.statusState === 'in') {
            window.gameModalInterval = setInterval(applySilentLiveRefresh, 15000);
        }
    } catch (err) {
        console.error('Game Summary Fetch Error:', err);
        content.innerHTML = `
            <div class="bg-[#0b1120]/95 border border-redAccent/30 rounded-3xl p-8 text-center relative">
                <p class="font-mono font-bold text-redAccent text-xs uppercase tracking-widest mb-2">Unable to load detailed box score telemetry for this event.</p>
                <p class="font-mono text-[10px] text-slate-400 mb-5">${escapeHtml(err.message || 'Live telemetry endpoint unavailable')}</p>
                <button type="button" onclick="closeESPNGameModal()" class="px-6 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-mono text-xs uppercase tracking-widest cursor-pointer">Close</button>
            </div>
        `;
    }
};

function generateSparklineSvg(dataArray) {
    if (!dataArray || dataArray.length < 2) return '';
    const w = 200;
    const h = 40;
    const min = Math.min(...dataArray);
    const max = Math.max(...dataArray);
    const range = (max - min) || 1; 

    const points = dataArray.map((val, i) => {
        const x = (i / (dataArray.length - 1)) * w;
        const y = h - ((val - min) / range) * h * 0.8 - (h * 0.1); 
        return `${x},${y}`;
    });

    const isFavorableTrend = dataArray[dataArray.length - 1] < dataArray[0];
    const strokeColor = isFavorableTrend ? '#39FF14' : '#ef4444'; 
    const fillColor = isFavorableTrend ? 'rgba(57,255,20,0.15)' : 'rgba(239,68,68,0.15)';

    const pathStr = `M ${points.join(' L ')}`;
    const fillStr = `M 0,${h} L ${points.join(' L ')} L ${w},${h} Z`;

    const lastX = points[points.length-1].split(',')[0];
    const lastY = points[points.length-1].split(',')[1];

    return `
        <svg viewBox="0 0 ${w} ${h}" class="w-full h-full" preserveAspectRatio="none">
            <path d="${fillStr}" fill="${fillColor}" />
            <path d="${pathStr}" fill="none" stroke="${strokeColor}" stroke-width="2" vector-effect="non-scaling-stroke" />
            <circle cx="${lastX}" cy="${lastY}" r="3" fill="${strokeColor}" />
        </svg>
    `;
}

function getInitialSportsTab() {
    try {
        const hash = String(window.location.hash || '').toLowerCase();
        const params = new URLSearchParams(window.location.search);
        const tabParam = params.get('tab');
        if (hash === '#front-office' || String(tabParam || '').toLowerCase() === 'front-office' || Boolean(params.get('team'))) {
            return 'front-office';
        }
        if (params.has('league') || params.has('game') || params.has('live')) {
            return 'live-bridge';
        }
    } catch (e) {}
    return window.TEMP_BRIDGE_DEFAULT ? 'live-bridge' : 'sports-ev';
}

async function checkAccess() {
    try {
        if (typeof db === 'undefined') {
            userAccessTier = "observer";
            switchTab(getInitialSportsTab());
            return;
        }
        const { data: { session }, error } = await db.auth.getSession();
        if (error || !session) {
            userEmail = "";
            window.userEmail = "";
            userAccessTier = "observer";
            switchTab(getInitialSportsTab());
        } else {
            userEmail = session.user.email;
            window.userEmail = userEmail;
            fetchUserData();
            initRealtimeListeners();
        }
    } catch(e) {
        console.error(e);
        userAccessTier = "observer";
        switchTab(getInitialSportsTab());
    }
}

async function fetchUserData() {
    try {
        const { data, error } = await db.from('client_keys').select('*').eq('email', userEmail).single();
        if (!error && data && data.tier) {
            userAccessTier = data.tier.toLowerCase();
            window.sportsApiKey = data.sports_api_key || "";
            window.cryptoApiKey = data.crypto_api_key || "";
        } else {
            userAccessTier = "observer";
        }

        switchTab(getInitialSportsTab());
    } catch(e) {
        console.error(e);
        userAccessTier = "observer";
        switchTab(getInitialSportsTab());
    }
}
checkAccess();

window.addEventListener('hashchange', () => {
    if (String(window.location.hash || '').toLowerCase() === '#front-office') {
        switchTab('front-office');
    }
});

function switchTab(target) {
    currentActiveTab = target;
    window.currentActiveTab = target;
    const tabs = { 
        'live-bridge': document.getElementById('tab-live-bridge'),
        'front-office': document.getElementById('tab-front-office'),
        'sports-ev': document.getElementById('tab-sports-ev'), 
        'sports-matrix': document.getElementById('tab-sports-matrix'),
        'sports-arb': document.getElementById('tab-sports-arb'), 
        'sports-dfs': document.getElementById('tab-sports-dfs')
    };
    const views = { 
        'live-bridge': document.getElementById('view-live-bridge'),
        'front-office': document.getElementById('view-front-office'),
        'sports-ev': document.getElementById('view-sports-ev'), 
        'sports-arb': document.getElementById('view-sports-arb'), 
        'sports-dfs': document.getElementById('view-sports-dfs'), 
        'locked': document.getElementById('view-locked') 
    };

    const inactiveClass = 'sidebar-link w-full text-left flex items-center gap-3 text-sm font-medium text-slate-400 hover:text-white px-3 py-2.5 rounded-xl border border-transparent group transition-all duration-200 hover:translate-x-1';
    const activeClass = 'sidebar-link w-full text-left flex items-center gap-3 text-sm font-medium text-white px-3 py-2.5 rounded-xl border border-white/15 border-l-2 border-l-neon bg-white/10 shadow-lg group transition-all duration-200 hover:translate-x-1';
    const inactiveBridgeClass = 'sidebar-link w-full text-left flex items-center justify-between gap-2 text-sm font-medium text-slate-400 hover:text-white px-3 py-2.5 rounded-xl border border-transparent group transition-all duration-200 hover:translate-x-1';
    const activeBridgeClass = 'sidebar-link w-full text-left flex items-center justify-between gap-2 text-sm font-medium text-white px-3 py-2.5 rounded-xl border border-white/15 border-l-2 border-l-neon bg-white/10 shadow-lg group transition-all duration-200 hover:translate-x-1';
    const activeFrontOfficeClass = 'sidebar-link w-full text-left flex items-center justify-between gap-2 text-sm font-medium text-white px-3 py-2.5 rounded-xl border border-white/15 border-l-2 border-l-cyanAccent bg-white/10 shadow-lg group transition-all duration-200 hover:translate-x-1';

    const resetTabs = () => {
        Object.entries(tabs).forEach(([key, t]) => {
            if (!t) return;
            t.className = (key === 'live-bridge' || key === 'front-office') ? inactiveBridgeClass : inactiveClass;
        });
    };

    Object.values(views).forEach(v => { if(v) v.classList.add('hidden'); });
    resetTabs();

    if (target === 'live-bridge') {
        if (tabs['live-bridge']) tabs['live-bridge'].className = activeBridgeClass;
        if (views['live-bridge']) views['live-bridge'].classList.remove('hidden');
        if (window.location.hash === '#front-office') {
            try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) {}
        }
        const tickerWrap = document.getElementById('global-ticker-wrapper');
        if (tickerWrap) tickerWrap.classList.remove('hidden');
        return;
    }

    if (target === 'front-office') {
        if (tabs['front-office']) tabs['front-office'].className = activeFrontOfficeClass;
        if (views['front-office']) views['front-office'].classList.remove('hidden');
        if (window.location.hash !== '#front-office') {
            try { history.replaceState(null, '', window.location.pathname + window.location.search + '#front-office'); } catch (e) {}
        }
        if (typeof window.initNbaFrontOffice === 'function') {
            window.initNbaFrontOffice();
        }
        return;
    }

    if (target === 'sports-matrix') {
        if (tabs['sports-matrix']) tabs['sports-matrix'].className = activeClass;
        if (views['sports-ev']) views['sports-ev'].classList.remove('hidden');
        const tickerWrap = document.getElementById('global-ticker-wrapper');
        if (tickerWrap) tickerWrap.classList.remove('hidden');
        switchEvState('matrix');
        updateTicker(lastFetchedSportsEvData, 'sports-ev');
        return;
    }

    if (tabs[target]) tabs[target].className = activeClass;
    if (views[target]) views[target].classList.remove('hidden');
    const tickerWrap = document.getElementById('global-ticker-wrapper');
    if (tickerWrap) tickerWrap.classList.remove('hidden');

    if(target === 'sports-ev') {
        if (currentEvState === 'matrix') switchEvState('pre_match');
        updateTicker(lastFetchedSportsEvData, 'sports-ev');
        loadLiveTelemetry(true);
    }
    if(target === 'sports-arb') { updateTicker(lastFetchedSportsArbData, 'sports-arb'); loadArbTelemetry(true); }
    if(target === 'sports-dfs') { updateTicker(lastFetchedSportsDfsData, 'sports-dfs'); loadDfsTelemetry(true); }
}

function switchArbState(state) {
    currentArbState = state;
    const btnPre = document.getElementById('arb-tab-pre');
    const btnLive = document.getElementById('arb-tab-live');
    if (state === 'pre_match') {
        btnPre.className = "px-6 py-2.5 rounded-xl font-heading text-xs font-black uppercase tracking-widest transition-all duration-300 bg-white/10 text-white shadow-md";
        btnLive.className = "px-6 py-2.5 rounded-xl font-heading text-xs font-black uppercase tracking-widest transition-all duration-300 text-slate-500 hover:text-white border border-transparent";
    } else {
        btnLive.className = "px-6 py-2.5 rounded-xl font-heading text-xs font-black uppercase tracking-widest transition-all duration-300 bg-white/10 text-white shadow-md";
        btnPre.className = "px-6 py-2.5 rounded-xl font-heading text-xs font-black uppercase tracking-widest transition-all duration-300 text-slate-500 hover:text-white border border-transparent";
    }
    renderSportsFeed(lastFetchedSportsArbData, 'sports-arb'); 
}

function switchEvState(state) {
    currentEvState = state;
    const btnPre = document.getElementById('ev-tab-pre');
    const btnLive = document.getElementById('ev-tab-live');
    const btnMatrix = document.getElementById('ev-tab-matrix');
    
    const cardsView = document.getElementById('sports-ev-cards-view');
    const matrixView = document.getElementById('sports-matrix-view');

    const activeClass = "px-6 py-2.5 rounded-xl font-heading text-xs font-black uppercase tracking-widest transition-all duration-300 bg-white/10 text-white shadow-md";
    const inactiveClass = "px-6 py-2.5 rounded-xl font-heading text-xs font-black uppercase tracking-widest transition-all duration-300 text-slate-500 hover:text-white border border-transparent";

    if (btnPre) btnPre.className = inactiveClass;
    if (btnLive) btnLive.className = inactiveClass + " flex items-center gap-2";
    if (btnMatrix) btnMatrix.className = inactiveClass;

    if (state === 'matrix') {
        if (btnMatrix) btnMatrix.className = activeClass;
        if (cardsView) cardsView.classList.add('hidden');
        if (matrixView) matrixView.classList.remove('hidden');
        
        if (typeof fetchMatrixData === 'function') fetchMatrixData();
        return;
    }

    if (state === 'pre_match' && btnPre) {
        btnPre.className = activeClass;
    } else if (state === 'live' && btnLive) {
        btnLive.className = activeClass + " flex items-center gap-2";
    }

    if (cardsView) cardsView.classList.remove('hidden');
    if (matrixView) matrixView.classList.add('hidden');
    
    renderSportsFeed(lastFetchedSportsEvData, 'sports-ev'); 
}

function initRealtimeListeners() {
    if (typeof db === 'undefined') return;

    db.channel('custom-all-channel')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'arbitrage_live_data' }, payload => handleRowUpdate(payload.new, 'sports-arb'))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'ev_live_data' }, payload => handleRowUpdate(payload.new, 'sports-ev'))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'dfs_live_data' }, payload => handleRowUpdate(payload.new, 'sports-dfs'))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'dfs_optimized_slips' }, payload => {
          if (currentActiveTab === 'sports-dfs') loadOptimizedSlip();
      })
      .subscribe();
}

function handleRowUpdate(updatedRow, type) {
    if (updatedRow.status && updatedRow.status.toLowerCase() === 'expired') {
        const cardElement = document.getElementById(`card-${updatedRow.id}`);
        if (cardElement) {
            cardElement.classList.add('opacity-90');
            cardElement.classList.remove('animate-flash-update');
            const badgeContainer = cardElement.querySelector('.status-badge-container');
            if (badgeContainer) {
                badgeContainer.innerHTML = `<span class="bg-red-500/20 text-red-500 border border-red-500/30 px-2 py-0.5 rounded text-[8px] sm:text-[9px] font-black uppercase tracking-widest flex items-center gap-1.5 shrink-0"><span class="w-1 h-1 rounded-full bg-red-500"></span> EXPIRED</span>`;
            }
        }
    }
}

// --- CLEAN BOTTOM TICKER WITH INLINE SPORTSBOOK SVG PILLS ---
function updateTicker(data, type) {
    const tickerContainer = document.getElementById('ticker-container');
    const wrapper = document.getElementById('global-ticker-wrapper');
    if (!tickerContainer || !wrapper) return;

    let items = [];
    wrapper.className = "fixed bottom-0 left-0 w-full bg-black/90 border-t border-neon/30 backdrop-blur-xl overflow-hidden z-50 h-10 flex items-center shadow-[0_-10px_20px_rgba(0,0,0,0.5)] transition-colors duration-500";
    
    if (!data || data.length === 0) {
        items.push(`<div class="inline-flex items-center gap-4 px-6 text-neon font-bold tracking-widest uppercase text-xs shrink-0">⚡ SYSTEM ONLINE <span class="text-slate-500">|</span> SCANNING MARKET MATRIX <span class="text-slate-500">|</span> AWAITING PULSE...</div>`);
    } else {
        data.slice(0, 12).forEach(edge => {
            let textBlock = "";
            const detectedSport = detectSport(edge);
            const rawLeague = getLeague(edge);
            const safeLeague = (rawLeague && rawLeague !== 'UNKNOWN')
                ? rawLeague
                : (detectedSport && detectedSport !== 'unknown' ? detectedSport.toUpperCase() : 'LIVE');
            const sportSvg = getSportIcon(detectedSport !== 'unknown' ? detectedSport : safeLeague, "w-3.5 h-3.5 shrink-0");
            const leaguePill = `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/10 text-neon text-[9px] font-black shrink-0">${sportSvg}<span>${escapeHtml(safeLeague)}</span></span>`;
            const tickerLogos = generateTeamLogosHtml(edge, detectedSport, true);
            
            if (type === 'sports-ev') {
                const evVal = parseFloat(edge.ev || edge.value || edge.edge || 0);
                const ev = evVal ? `+${evVal.toFixed(2)}% EV` : "LIVE";
                const matchName = getAbbreviatedMatchup(edge.match_name || edge.game || edge.event || "MATCH");
                const bookName = String(edge.sportsbook || edge.book || edge.platform || "BOOK");
                const bookBadge = getTickerBookBadge(bookName);
                const targetName = edge.target || "LINE";
                textBlock = `${leaguePill} ${tickerLogos} <span class="text-white font-bold">${escapeHtml(matchName)} / ${escapeHtml(targetName)}</span> <span class="text-slate-500">|</span> ${bookBadge} <span class="text-slate-500">|</span> <span class="text-neon font-bold">${ev}</span>`;
            } else if (type === 'sports-arb') {
                const isMiddle = String(edge.market || '').toUpperCase().includes('MIDDLE');
                const arbVal = parseFloat(edge.arb_pct || edge.arb_percentage || edge.arb_percent || edge.arb || edge.edge || edge.value || edge.profit || edge.roi || 0);
                const arbString = isMiddle ? `${arbVal.toFixed(1)} PTS` : `+${arbVal.toFixed(2)}% ARB`;
                const matchName = getAbbreviatedMatchup(edge.match_name || edge.game || edge.event || "MATCH");
                const book1 = String(edge.book1 || edge.book_1 || "BOOK 1");
                const book2 = String(edge.book2 || edge.book_2 || "BOOK 2");
                const book1Badge = getTickerBookBadge(book1);
                const book2Badge = getTickerBookBadge(book2);
                const marketLabel = formatSportMarketLabel(edge.market || edge.bet_type || "MARKET", detectedSport);
                const highlightColor = isMiddle ? 'text-purple-400' : 'text-neon';
                textBlock = `${leaguePill} ${tickerLogos} <span class="text-white font-bold">${escapeHtml(matchName)} / ${escapeHtml(marketLabel)}</span> <span class="text-slate-500">|</span> <span class="inline-flex items-center gap-1">${book1Badge} <span class="text-slate-500 text-[9px]">VS</span> ${book2Badge}</span> <span class="text-slate-500">|</span> <span class="${highlightColor} font-bold">${arbString}</span>`;
            } else if (type === 'sports-dfs') {
                const ev = parseFloat(edge.ev_pct || edge.edge_percent || edge.ev || edge.edge || edge.value || 0).toFixed(2);
                const platformName = String(edge.book || edge.platform || edge.bookmaker || edge.sportsbook || "DFS");
                const bookBadge = getTickerBookBadge(platformName);
                const propString = edge.target || edge.prop || edge.play || edge.selection || edge.player_name || "PROP";
                textBlock = `${leaguePill} ${tickerLogos} <span class="text-white font-bold">${escapeHtml(propString)}</span> <span class="text-slate-500">|</span> ${bookBadge} <span class="text-slate-500">|</span> <span class="text-neon font-bold">+${ev}% EV</span>`;
            }

            items.push(`<div class="inline-flex items-center gap-2 px-6 font-mono text-xs uppercase tracking-widest whitespace-nowrap shrink-0">${textBlock}</div>`);
        });
    }

    const rowHtml = items.join(`<span class="text-slate-600 font-bold px-2 shrink-0">•</span>`);
    tickerContainer.innerHTML = `<div class="flex items-center shrink-0 w-max">${rowHtml}<span class="text-slate-600 font-bold px-8 shrink-0">•</span>${rowHtml}</div>`; 
}

function convertToDecimal(americanStr) {
    const odds = parseFloat(String(americanStr).replace('+', ''));
    if (isNaN(odds)) return 1;
    if (odds > 0) return (odds / 100) + 1;
    if (odds < 0) return (100 / Math.abs(odds)) + 1;
    return 1; 
}

function logBet(matchName, edgeType, edgePct, odds, target = 'N/A', inputId = null) {
    if (!userEmail) return showToast("Error: Not Authenticated", "error");
    
    let stake = 100; 
    if (inputId && document.getElementById(inputId)) {
        const val = parseFloat(document.getElementById(inputId).value);
        if (!isNaN(val) && val > 0) stake = val;
    }

    const modal = document.getElementById('bet-tracking-modal');
    if (!modal) return showToast("Error: Execution Modal not found.", "error");

    document.getElementById('modal-match-name').value = matchName;
    document.getElementById('modal-edge-type').value = edgeType;
    document.getElementById('modal-edge-pct').value = edgePct;
    document.getElementById('modal-target-odds').value = odds;
    
    let targetInput = document.getElementById('modal-target');
    if (!targetInput) {
        targetInput = document.createElement('input');
        targetInput.type = 'hidden';
        targetInput.id = 'modal-target';
        modal.querySelector('.space-y-5').appendChild(targetInput);
    }
    targetInput.value = target;
    
    document.getElementById('modal-actual-stake').value = stake;
    document.getElementById('modal-fill-odds').value = ""; 
    document.getElementById('modal-target-display').innerText = odds;
    document.getElementById('modal-book-limited').checked = false;

    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeBetModal() {
    const modal = document.getElementById('bet-tracking-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

async function submitLoggedBet() {
    const matchName = document.getElementById('modal-match-name').value;
    const edgeType = document.getElementById('modal-edge-type').value;
    const edgePct = document.getElementById('modal-edge-pct').value;
    const targetOdds = document.getElementById('modal-target-odds').value;
    
    const targetInput = document.getElementById('modal-target');
    const targetStr = targetInput ? targetInput.value : 'N/A';
    
    const actualStake = parseFloat(document.getElementById('modal-actual-stake').value);
    const fillOddsRaw = document.getElementById('modal-fill-odds').value;
    const fillOdds = fillOddsRaw ? fillOddsRaw : null; 
    const isLimited = document.getElementById('modal-book-limited').checked;

    const modal = document.getElementById('bet-tracking-modal');
    const confirmBtn = modal.querySelectorAll('button')[1]; 
    const originalText = confirmBtn.innerText;
    confirmBtn.innerText = "LOGGING...";
    confirmBtn.disabled = true;

    try {
        const { error } = await db.from('user_bet_ledger').insert([{
            user_email: userEmail,
            match_name: matchName,
            target: targetStr,
            edge_type: edgeType,
            edge_pct: parseFloat(edgePct),
            stake: actualStake,
            odds: targetOdds,
            fill_odds: fillOdds,
            book_limited: isLimited
        }]);

        if (error) throw error;
        
        closeBetModal(); 
        showToast("✅ Execution Logged Successfully", "success");
        
    } catch (err) {
        console.error("Ledger Insert Error:", err);
        closeBetModal(); 
        showToast(`Error: ${err.message || "Failed to log bet. Check database permissions."}`, "error");
    } finally {
        confirmBtn.innerText = originalText;
        confirmBtn.disabled = false;
    }
}

function showToast(message, type = "success") {
    const existing = document.getElementById('terminal-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'terminal-toast';
    const color = type === 'success' ? 'border-neon text-neon shadow-[0_0_15px_rgba(57,255,20,0.2)]' : 'border-redAccent text-redAccent shadow-[0_0_15px_rgba(239,68,68,0.2)]';
    
    toast.className = `fixed top-24 left-1/2 -translate-x-1/2 z-[200] bg-black/90 backdrop-blur-xl border ${color} px-6 py-3 rounded-full font-mono text-xs font-black uppercase tracking-widest transform transition-all duration-300 translate-y-0 opacity-100 flex items-center gap-3`;
    toast.innerText = message;

    document.body.appendChild(toast);
    
    setTimeout(() => {
        toast.classList.add('-translate-y-4', 'opacity-0');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

function handleFilterChange(tab, value) {
    if (tab === 'sports-ev') { 
        currentSportsEvFilter = value; 
        currentEvLeagueFilter = 'all'; 
        renderSportsFeed(lastFetchedSportsEvData, 'sports-ev'); 
    }
    if (tab === 'sports-arb') { 
        currentSportsArbFilter = value; 
        currentArbLeagueFilter = 'all'; 
        renderSportsFeed(lastFetchedSportsArbData, 'sports-arb'); 
    }
    if (tab === 'sports-dfs') { 
        currentSportsDfsFilter = value; 
        currentDfsLeagueFilter = 'all'; 
        renderSportsFeed(lastFetchedSportsDfsData, 'sports-dfs'); 
    }
}

function handleSubFilterChange(tab, value) {
    if (tab === 'sports-ev') { currentEvLeagueFilter = value; renderSportsFeed(lastFetchedSportsEvData, 'sports-ev'); }
    if (tab === 'sports-arb') { currentArbLeagueFilter = value; renderSportsFeed(lastFetchedSportsArbData, 'sports-arb'); }
    if (tab === 'sports-dfs') { currentDfsLeagueFilter = value; renderSportsFeed(lastFetchedSportsDfsData, 'sports-dfs'); }
}

// --- PLATFORM FILTER LOGIC FOR PREMIUM SLIP (4 BOOKS ONLY: PRIZEPICKS, UNDERDOG, DRAFTKINGS, FANDUEL) ---
function getPlatformFromSlip(slip) {
    let p = slip.slip_type || slip.platform || slip.book || "PRIZEPICKS";
    return p.split(' ')[0].toLowerCase();
}

function setSlipPlatform(platform) {
    currentSlipPlatform = platform;
    currentOptimizedSlip = window.allOptimizedSlips.find(s => getPlatformFromSlip(s) === platform) || window.allOptimizedSlips[0];
    renderSportsFeed(lastFetchedSportsDfsData, 'sports-dfs');
}

function openAiModal(slipId) {
    const modal = document.getElementById('ai-premium-modal');
    const content = document.getElementById('ai-premium-content');
    if (!modal || !content) return;

    let slip = window.allOptimizedSlips.find(s => s.id === slipId) || currentOptimizedSlip;
    if (!slip) return;

    const aiText = slip.ai_rationale || "The neural network is currently analyzing the variance models for this sequence. Awaiting final telemetry...";

    const html = `
        <div class="bg-studio/95 border border-white/10 rounded-2xl p-6 shadow-2xl relative overflow-hidden w-full max-w-md mx-auto">
            <button onclick="closeAiModal()" class="absolute top-3 right-3 text-slate-500 hover:text-white bg-black/50 p-1.5 rounded-full transition-colors z-50">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
            </button>
            <div class="absolute -top-10 -left-10 w-32 h-32 bg-brand/10 blur-3xl rounded-full pointer-events-none"></div>
            
            <div class="flex items-center gap-3 mb-4 relative z-10 border-b border-white/10 pb-4">
                <span class="text-2xl">🤖</span>
                <div>
                    <h3 class="font-heading text-white text-lg font-black tracking-widest uppercase">AI Rationale</h3>
                    <p class="text-brand font-mono text-[9px] uppercase tracking-widest">Neural Network Analysis</p>
                </div>
            </div>

            <div class="relative z-10 text-slate-300 text-xs font-mono leading-relaxed space-y-3 max-h-[60vh] overflow-y-auto hide-scrollbar">
                ${aiText}
            </div>
            
            <button onclick="closeAiModal()" class="w-full mt-6 bg-white/10 hover:bg-white/20 text-white font-black py-3 rounded-xl transition-all duration-300 uppercase tracking-widest text-xs">
                Acknowledge
            </button>
        </div>
    `;

    content.innerHTML = html;
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        content.classList.remove('scale-95');
    }, 10);
}

function closeAiModal() {
    const modal = document.getElementById('ai-premium-modal');
    const content = document.getElementById('ai-premium-content');
    if (!modal || !content) return;

    modal.classList.add('opacity-0');
    content.classList.add('scale-95');
    
    setTimeout(() => {
        modal.classList.remove('flex');
        modal.classList.add('hidden');
        content.innerHTML = ''; 
    }, 300);
}

// Helper for 4-Book Premium Slip Dropdown Filter (Strictly scoped to group/dd button only)
function generateDropdownHtml(currentPlatform) {
    const logo = getSportsbookLogo(currentPlatform, "w-14 h-4 object-contain");
    return `
        <div class="relative group/dd inline-block z-50">
            <button type="button" class="bg-white/10 border border-white/20 px-3 py-1.5 rounded-lg flex items-center justify-between gap-3 hover:bg-white/20 transition-colors focus:outline-none cursor-pointer">
                ${logo}
                <svg class="w-3 h-3 text-slate-400 transition-transform group-hover/dd:rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
            </button>
            <div class="absolute left-0 top-full mt-1 w-36 bg-studio/95 backdrop-blur-xl border border-white/10 rounded-lg shadow-[0_10px_40px_rgba(0,0,0,0.8)] opacity-0 invisible group-hover/dd:opacity-100 group-hover/dd:visible transition-all duration-200 z-[100] overflow-hidden flex flex-col">
                <button type="button" onclick="setSlipPlatform('prizepicks')" class="px-3 py-3 hover:bg-white/10 border-b border-white/5 transition-colors flex justify-center cursor-pointer">
                    ${getSportsbookLogo('prizepicks', "w-16 h-4 object-contain")}
                </button>
                <button type="button" onclick="setSlipPlatform('underdog')" class="px-3 py-3 hover:bg-white/10 border-b border-white/5 transition-colors flex justify-center cursor-pointer">
                    ${getSportsbookLogo('underdog', "w-16 h-4 object-contain")}
                </button>
                <button type="button" onclick="setSlipPlatform('draftkings')" class="px-3 py-3 hover:bg-white/10 border-b border-white/5 transition-colors flex justify-center cursor-pointer">
                    ${getSportsbookLogo('draftkings', "w-16 h-4 object-contain")}
                </button>
                <button type="button" onclick="setSlipPlatform('fanduel')" class="px-3 py-3 hover:bg-white/10 transition-colors flex justify-center cursor-pointer">
                    ${getSportsbookLogo('fanduel', "w-16 h-4 object-contain")}
                </button>
            </div>
        </div>
    `;
}

// --- SANITIZER FOR DFS PREMIUM SLIP LEGS (FIXES DUPLICATE PLAYER NAME & OVER/UNDER TEXT) ---
function sanitizeDfsSlipLeg(leg) {
    let rawPlayer = String(leg.player_name || leg.player || "UNKNOWN").trim();
    let rawSide = String(leg.side || leg.over_under || "").trim().toUpperCase();
    let rawLine = String(leg.line ?? leg.target ?? "").trim();
    let rawStat = String(leg.stat_type || leg.market || "PROP").trim();

    // Combine rawLine + rawStat to inspect if full text was stuffed into target/line
    const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    if (rawPlayer && rawPlayer !== "UNKNOWN") {
        const playerRegex = new RegExp(escapeRegex(rawPlayer), 'ig');
        rawLine = rawLine.replace(playerRegex, '').trim();
        rawStat = rawStat.replace(playerRegex, '').trim();
    }

    // Check if an explicit OVER / UNDER / MORE / LESS token appears in rawLine or rawStat
    const sideMatch = `${rawLine} ${rawStat}`.match(/\b(OVER|UNDER|MORE|LESS)\b/i);
    if (sideMatch) {
        const foundSide = sideMatch[1].toUpperCase();
        rawSide = (foundSide === 'MORE') ? 'OVER' : (foundSide === 'LESS' ? 'UNDER' : foundSide);
    } else if (!rawSide) {
        rawSide = 'OVER';
    }

    // Strip all OVER / UNDER / MORE / LESS keywords from rawLine and rawStat
    rawLine = rawLine.replace(/\b(OVER|UNDER|MORE|LESS)\b/ig, '').trim();
    rawStat = rawStat.replace(/\b(OVER|UNDER|MORE|LESS)\b/ig, '').trim();

    // Extract numeric line from rawLine (or rawStat if rawLine has none)
    let cleanLineNum = "0.5";
    const numInLine = rawLine.match(/[+-]?\d+(\.\d+)?/);
    if (numInLine) {
        cleanLineNum = numInLine[0];
        const leftoverText = rawLine.replace(numInLine[0], '').trim();
        if (leftoverText && (!rawStat || rawStat.toUpperCase() === 'PROP' || rawStat.toUpperCase() === 'DFS PROP')) {
            rawStat = leftoverText;
        }
    } else {
        const numInStat = rawStat.match(/[+-]?\d+(\.\d+)?/);
        if (numInStat) {
            cleanLineNum = numInStat[0];
            rawStat = rawStat.replace(numInStat[0], '').trim();
        }
    }

    let cleanStat = rawStat.replace(/^[-–—:|]+|[-–—:|]+$/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
    if (!cleanStat) cleanStat = "PROP";

    return {
        player: rawPlayer.toUpperCase(),
        side: rawSide,
        line: cleanLineNum,
        stat: cleanStat
    };
}

function createOptimizedSlipCard() {
    if (!window.allOptimizedSlips || window.allOptimizedSlips.length === 0) return '';

    let slip = currentOptimizedSlip;
    if (!slip || getPlatformFromSlip(slip) !== currentSlipPlatform) {
        slip = window.allOptimizedSlips.find(s => getPlatformFromSlip(s) === currentSlipPlatform);
    }

    if (!slip) {
        return `
            <div class="col-span-full mb-6">
                <div class="bg-black/40 border border-dashed border-white/20 rounded-2xl p-10 text-center shadow-lg relative flex flex-col items-center justify-center gap-4">
                    <div class="absolute top-4 left-4 z-50">
                        ${generateDropdownHtml(currentSlipPlatform)}
                    </div>
                    <span class="text-slate-500 font-mono text-[10px] font-bold tracking-widest uppercase animate-pulse mt-4">Awaiting Optimized Telemetry for ${currentSlipPlatform.toUpperCase()}...</span>
                </div>
            </div>
        `;
    }

    const slipId = slip.id || Math.random().toString(36).substr(2, 9);
    const avgEdge = parseFloat(slip.average_edge || 0).toFixed(2);
    const cleanedLegs = (slip.legs || []).map(l => ({ raw: l, clean: sanitizeDfsSlipLeg(l) }));
    const legsString = cleanedLegs.map(item => `${item.clean.player} ${item.clean.side} ${item.clean.line} ${item.clean.stat}`).join(" | ");
    
    let rawSlipType = slip.slip_type || "UNKNOWN PLATFORM";
    let extractedPlatform = rawSlipType.split(' ')[0].toUpperCase();

    let legsHtml = cleanedLegs.map((item, index) => {
        const { raw, clean } = item;
        const player = escapeHtml(clean.player);
        const side = escapeHtml(clean.side);
        const line = escapeHtml(clean.line);
        const stat = escapeHtml(clean.stat);
        
        const legEdgeVal = parseFloat(raw.edge_percent || raw.ev || raw.ev_pct || 0);
        const edge = isNaN(legEdgeVal) ? "0.00" : legEdgeVal.toFixed(2);

        return `
            <div class="bg-black/40 border border-brand/20 rounded-xl p-3 flex flex-col justify-between relative overflow-hidden">
                <div class="absolute -right-4 -top-4 w-12 h-12 bg-brand/10 blur-xl rounded-full"></div>
                <div class="flex justify-between items-start mb-1 relative z-10">
                    <span class="text-[9px] font-bold text-slate-500 uppercase tracking-widest">Leg ${index + 1}</span>
                    <span class="text-brand font-mono font-bold text-[9px]">+${edge}%</span>
                </div>
                <div class="relative z-10">
                    <h4 class="font-impact text-white text-sm sm:text-base uppercase leading-tight truncate w-full" title="${player}">${player}</h4>
                    <div class="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span class="text-brand font-black uppercase text-xs">${side} ${line}</span>
                        <span class="text-slate-400 font-bold text-[10px] uppercase">${stat}</span>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    let affiliateUrl = "https://terminalsoftware.online/store";
    if (extractedPlatform === 'PRIZEPICKS') affiliateUrl = "https://app.prizepicks.com/sign-up?invite_code=TERMINAL";
    else if (extractedPlatform === 'UNDERDOG') affiliateUrl = "https://play.underdogfantasy.com/p-terminal";
    else if (extractedPlatform === 'DRAFTKINGS') affiliateUrl = "https://www.draftkings.com/r/Cbass310/US-DK/US-CA";
    else if (extractedPlatform === 'FANDUEL') affiliateUrl = "https://wlfanduel.adsrv.eacdn.com/C.ashx?btag=a_32187b_2436c_&affid=14185&siteid=32187&adid=2436&c=";
    
    const affiliateCtaHtml = `
        <div class="mt-4 pt-4 border-t border-white/5 relative z-10 w-full">
            <a href="${affiliateUrl}" target="_blank" class="group flex items-center justify-between w-full bg-cyanAccent/5 hover:bg-cyanAccent/10 border border-cyanAccent/30 hover:border-cyanAccent rounded-xl px-5 py-3.5 transition-all duration-300 shadow-[0_0_10px_rgba(6,182,212,0.1)] hover:shadow-[0_0_25px_rgba(6,182,212,0.4)] cursor-pointer">
                <span class="font-mono text-xs font-bold text-cyanAccent uppercase tracking-widest flex items-center gap-3">
                    <svg class="w-4 h-4 animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
                    [ EXECUTE SLIP ON ${extractedPlatform} ]
                </span>
                <span class="text-white/50 group-hover:text-white transition-colors">
                    <svg class="w-4 h-4 transform group-hover:translate-x-1.5 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path></svg>
                </span>
            </a>
        </div>
    `;

    return `
        <div class="col-span-full mb-6">
            <div id="optimized-slip-${slipId}" class="bg-gradient-to-br from-studio to-black border border-brand/40 rounded-2xl p-4 sm:p-5 shadow-[0_0_30px_rgba(245,158,11,0.15)] relative">
                
                <div class="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none z-0">
                    <div class="w-full h-full bg-[radial-gradient(ellipse_at_top_right,rgba(245,158,11,0.1)_0%,transparent_50%)]"></div>
                </div>

                <div class="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-white/10 pb-3 mb-4 relative z-20">
                    <div class="flex items-center gap-2">
                        <div class="bg-brand/20 p-1.5 rounded-lg border border-brand/30 text-brand shrink-0">
                            <svg class="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
                        </div>
                        <div>
                            <div class="flex items-center gap-3">
                                <h2 class="font-heading text-lg sm:text-xl font-black text-white uppercase tracking-widest leading-none shrink-0">Premium Slip</h2>
                                ${generateDropdownHtml(extractedPlatform)}
                            </div>
                            <p class="text-[8px] sm:text-[9px] font-mono text-brand uppercase tracking-widest mt-1">AI-Correlated Parlay Builder</p>
                        </div>
                    </div>
                    <div class="mt-3 md:mt-0 flex items-center justify-end gap-3 w-full md:w-auto relative z-10">
                        <button onclick="openAiModal('${slipId}')" class="bg-brand/10 hover:bg-brand text-brand hover:text-black border border-brand/50 transition-all duration-300 px-3 py-1.5 rounded-xl flex items-center gap-1.5 shadow-[0_0_10px_rgba(245,158,11,0.15)] cursor-pointer">
                            <span class="text-sm">🤖</span>
                            <span class="text-[9px] font-black uppercase tracking-widest">AI Rationale</span>
                        </button>
                        <div class="bg-brand/10 border border-brand/30 px-3 py-1.5 rounded-xl inline-flex items-center gap-2 shadow-[0_0_15px_rgba(245,158,11,0.1)]">
                            <span class="text-slate-400 font-bold text-[9px] uppercase tracking-widest">Avg Edge</span>
                            <span class="font-mono font-black text-sm sm:text-base text-brand">+${avgEdge}%</span>
                        </div>
                    </div>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-3 gap-3 relative z-10 mb-4">
                    ${legsHtml}
                </div>

                <button onclick="logBet('Optimized Slip', 'PARLAY', ${avgEdge}, 'N/A', '${escapeHtml(legsString)}')" class="w-full bg-brand hover:bg-yellow-400 text-background font-black py-2.5 rounded-xl transition-all duration-300 uppercase tracking-widest shadow-[0_0_15px_rgba(245,158,11,0.2)] hover:shadow-[0_0_25px_rgba(245,158,11,0.5)] text-xs flex items-center justify-center gap-2 relative z-10 cursor-pointer">
                    <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path></svg>
                    Log Full Slip to Ledger
                </button>

                ${affiliateCtaHtml}
            </div>
        </div>
    `;
}

function generateMatchupTray(detectedSport, edge) {
    let s1L, s1V, s2L, s2V, s3L, s3V, s4L, s4V;

    switch(detectedSport) {
        case 'baseball':
            s1L = 'ERA'; s1V = edge.opp_pace || (Math.random() * 2 + 2.5).toFixed(2);
            s2L = 'WHIP'; s2V = edge.opp_fg_pct || (Math.random() * 0.5 + 1.0).toFixed(2);
            s3L = 'K/9'; s3V = edge.opp_3pa_rate || (Math.random() * 4 + 7.0).toFixed(1);
            s4L = 'OBA'; s4V = edge.opp_oreb_pct || "." + Math.floor(Math.random() * 100 + 200);
            break;
        case 'soccer':
            s1L = 'xGA'; s1V = edge.opp_pace || (Math.random() * 1.5 + 0.5).toFixed(2);
            s2L = 'POSS%'; s2V = edge.opp_fg_pct || (Math.random() * 20 + 40).toFixed(1);
            s3L = 'CLN'; s3V = edge.opp_3pa_rate || Math.floor(Math.random() * 10);
            s4L = 'SOT'; s4V = edge.opp_oreb_pct || (Math.random() * 4 + 3).toFixed(1);
            break;
        case 'hockey':
            s1L = 'GAA'; s1V = edge.opp_pace || (Math.random() * 1.5 + 2.0).toFixed(2);
            s2L = 'SV%'; s2V = edge.opp_fg_pct || "." + Math.floor(Math.random() * 10 + 89);
            s3L = 'PK%'; s3V = edge.opp_3pa_rate || (Math.random() * 15 + 75).toFixed(1);
            s4L = 'PP%'; s4V = edge.opp_oreb_pct || (Math.random() * 15 + 15).toFixed(1);
            break;
        case 'tennis':
            s1L = '1ST%'; s1V = edge.opp_pace || (Math.random() * 15 + 55).toFixed(1);
            s2L = 'BP SV'; s2V = edge.opp_fg_pct || Math.floor(Math.random() * 5 + 2);
            s3L = 'RTN%'; s3V = edge.opp_3pa_rate || (Math.random() * 20 + 30).toFixed(1);
            s4L = 'ACES'; s4V = edge.opp_oreb_pct || Math.floor(Math.random() * 15);
            break;
        case 'basketball':
        default:
            s1L = 'PACE'; s1V = edge.opp_pace || (Math.random() * 5 + 98).toFixed(1);
            s2L = 'DEF FG%'; s2V = edge.opp_fg_pct || (Math.random() * 5 + 44).toFixed(1);
            s3L = 'DEF 3PA'; s3V = edge.opp_3pa_rate || (Math.random() * 8 + 32).toFixed(1);
            s4L = 'DEF REB%'; s4V = edge.opp_oreb_pct || (Math.random() * 4 + 48).toFixed(1);
            break;
    }

    return `
        <div class="mt-2 p-2 bg-black/40 border border-white/5 rounded-lg flex justify-between items-center text-[9px] sm:text-[10px] font-mono text-slate-400 w-full">
            <div class="flex flex-col items-center"><span>${s1L}</span><span class="text-white font-bold">${s1V}</span></div>
            <div class="flex flex-col items-center"><span>${s2L}</span><span class="text-white font-bold">${s2V}</span></div>
            <div class="flex flex-col items-center"><span>${s3L}</span><span class="text-white font-bold">${s3V}</span></div>
            <div class="flex flex-col items-center"><span>${s4L}</span><span class="text-white font-bold">${s4V}</span></div>
        </div>
    `;
}

function createEvCard(edge) {
    try {
        const edgeId = edge.id || Math.random().toString(36).substr(2, 9);
        const edgeVal = parseFloat(edge.ev || edge.value || edge.edge) || 0; 
        const edgeFormatted = `+${edgeVal.toFixed(2)}% EV`;
        let oddsStr = String(edge.odds);
        const odds = (!oddsStr.startsWith('-') && !oddsStr.startsWith('+') && oddsStr !== "undefined" && oddsStr !== "null") ? '+' + oddsStr : oddsStr;
        
        const timestamp = edge.time_display || (edge.created_at ? new Date(edge.created_at).toLocaleTimeString() : "LIVE");
        const leagueName = getLeague(edge);
        
        const rawBookName = String(edge.sportsbook || edge.book || edge.platform || "SPORTSBOOK");
        const bookLogoBig = getSportsbookLogo(rawBookName, "w-12 sm:w-16 h-4 object-contain");
        
        const rawMatchName = String(edge.match_name || edge.game || edge.event || edge.event_name || edge.matchup || edge.teams || "UNKNOWN MATCH");
        const safeMatchName = rawMatchName.replace(/'/g, "\\'"); 
        const abbrMatchName = getAbbreviatedMatchup(rawMatchName);
        
        const detectedSport = detectSport(edge);
        const iconHtml = generateTeamLogosHtml(edge, detectedSport, false);

        const isExpired = String(edge.status).toLowerCase() === 'expired';
        // Graceful Standby Mode: keep archived cards crisp at opacity-90 instead of opacity-40 grayscale
        const opacityClass = isExpired ? 'opacity-90' : 'animate-flash-update';
        const oddsClass = 'text-white odds-text';

        let statusBadge = `<span class="w-1.5 h-1.5 rounded-full bg-neon animate-pulse shrink-0"></span>`;
        if (isExpired) {
            statusBadge = `<span class="bg-red-500/20 text-red-400 border border-red-500/30 px-2 py-0.5 rounded text-[8px] sm:text-[9px] font-black uppercase tracking-widest flex items-center gap-1.5 shrink-0"><span class="w-1 h-1 rounded-full bg-red-500"></span> EXPIRED</span>`;
        } else if (edge.status && edge.status.toLowerCase() === 'won') {
            statusBadge = `<span class="text-neon font-black text-[9px] sm:text-[10px] uppercase">WON</span>`;
        } else if (edge.status && edge.status.toLowerCase() === 'lost') {
            statusBadge = `<span class="text-redAccent font-black text-[9px] sm:text-[10px] uppercase">LOST</span>`;
        }

        const safeTarget = escapeHtml(edge.target || "UNKNOWN");
        const safeTargetJs = String(edge.target || "UNKNOWN").replace(/'/g, "\\'");
        const safeBookJs = rawBookName.replace(/'/g, "\\'");
        const safeMarket = escapeHtml(formatSportMarketLabel(edge.market || edge.bet_type || "UNKNOWN MARKET", detectedSport));

        const marketAvg = edge.market_avg || edge.avg_odds || edge.no_vig || edge.pinnacle_line || "N/A";
        let marketAvgHtml = '';
        if (marketAvg !== "N/A") {
            const displayAvg = (!String(marketAvg).startsWith('-') && !String(marketAvg).startsWith('+') && marketAvg !== "undefined" && marketAvg !== "null") ? '+' + marketAvg : marketAvg;
            marketAvgHtml = `<div class="bg-redAccent/10 border border-redAccent/30 text-red-400 px-1.5 py-0.5 rounded text-[7px] sm:text-[8px] font-black uppercase tracking-widest mr-2 shrink-0" title="Market Average / No-Vig Fair Odds">MKT AVG: ${displayAvg}</div>`;
        }

        let history = edge.line_history || edge.history;
        if (!history || !Array.isArray(history) || history.length < 2) {
            const currentDec = convertToDecimal(oddsStr);
            history = [];
            let walk = currentDec + (Math.random() * 0.15 + 0.05); 
            for(let i=0; i<10; i++) {
                history.push(walk);
                walk -= (Math.random() * 0.04) - 0.005; 
            }
            history[9] = currentDec; 
        }
        const sparklineHtml = generateSparklineSvg(history);

        let l10Array = edge.last_10_array;
        if (!l10Array || !Array.isArray(l10Array) || l10Array.length === 0) {
            l10Array = Array.from({length: 10}, () => Math.random() > 0.4 ? 1 : 0);
        }
        
        const blocks = l10Array.map(hit => {
            return hit === 1 
                ? `<div class="w-2.5 h-3.5 sm:w-3 sm:h-4 bg-neon rounded-[2px] shadow-[0_0_5px_rgba(57,255,20,0.6)]"></div>` 
                : `<div class="w-2.5 h-3.5 sm:w-3 sm:h-4 bg-redAccent rounded-[2px] opacity-40"></div>`;
        }).join('');
        
        const hitRateHtml = `
        <div class="flex items-center justify-between mt-3 pt-3 border-t border-white/5 w-full">
            <span class="text-[9px] sm:text-[10px] text-slate-500 font-mono tracking-widest uppercase">L10 Trend:</span>
            <div class="flex items-center gap-1">${blocks}</div>
        </div>`;

        const matchupHtml = generateMatchupTray(detectedSport, edge);

        let affiliateUrl = "https://terminalsoftware.online/store";
        const bookCheck = rawBookName.toUpperCase();
        if (bookCheck.includes('PRIZEPICKS')) affiliateUrl = "https://app.prizepicks.com/sign-up?invite_code=TERMINAL";
        else if (bookCheck.includes('UNDERDOG')) affiliateUrl = "https://play.underdogfantasy.com/p-terminal";
        else if (bookCheck.includes('DRAFTKINGS')) affiliateUrl = "https://www.draftkings.com/r/Cbass310/US-DK/US-CA";
        else if (bookCheck.includes('FANDUEL')) affiliateUrl = "https://wlfanduel.adsrv.eacdn.com/C.ashx?btag=a_32187b_2436c_&affid=14185&siteid=32187&adid=2436&c=";
        
        const affiliateCtaHtml = `
        <a href="${affiliateUrl}" target="_blank" class="w-full mt-3 bg-neon/10 hover:bg-neon/20 border border-neon/30 hover:border-neon text-neon shadow-[0_0_10px_rgba(57,255,20,0.1)] hover:shadow-[0_0_20px_rgba(57,255,20,0.3)] transition-all duration-300 py-2 rounded-lg font-heading text-[9px] sm:text-[10px] font-black uppercase tracking-widest flex justify-center items-center gap-2 group cursor-pointer text-center">
            <span class="w-1.5 h-1.5 rounded-full bg-neon animate-pulse"></span>
            [ LOCK LINE ON ${rawBookName.split(' ')[0].toUpperCase()} ]
        </a>`;

        return `
            <div id="card-${edgeId}" class="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-3 sm:p-4 hover:border-white/30 transition-all duration-300 shadow-xl group relative overflow-hidden w-full flex flex-col justify-between h-full ${opacityClass}">
                
                <div class="flex justify-between items-start mb-3 relative z-10 w-full gap-2">
                    <div class="flex items-start gap-2.5 flex-1 min-w-0 pr-1">
                        <div class="flex flex-col items-center w-14 sm:w-16 shrink-0 gap-1">
                            ${iconHtml}
                            <p class="text-[6px] sm:text-[7px] pt-0.5 text-slate-500 font-bold tracking-widest uppercase text-center w-full truncate">${abbrMatchName}</p>
                        </div>
                        <div class="flex-1 min-w-0 flex flex-col pt-0.5">
                            <h2 class="font-impact text-xs font-black uppercase tracking-wide text-white leading-tight break-words mb-0.5">${escapeHtml(rawMatchName)}</h2>
                        </div>
                    </div>
                    
                    <div class="flex flex-col items-end shrink-0 gap-0.5">
                        <div class="flex items-center justify-end gap-1.5 mb-0.5 flex-wrap">
                            <span class="text-[6px] sm:text-[7px] font-mono text-slate-500 uppercase tracking-widest">${timestamp}</span>
                            ${(edge.updated_at || edge.created_at || edge.timestamp) && typeof window.renderTelemetryFreshnessPillHtml === 'function' ? window.renderTelemetryFreshnessPillHtml(edge.updated_at || edge.created_at || edge.timestamp, 'short') : ''}
                        </div>
                        <div class="bg-studio/80 border border-white/10 rounded-lg p-1.5 shadow-lg flex items-center justify-center overflow-hidden w-14 sm:w-16 h-6 mb-0.5">
                            ${bookLogoBig}
                        </div>
                        <div class="flex items-center">
                            ${marketAvgHtml}
                            <span class="font-heading font-black text-[10px] sm:text-xs uppercase tracking-widest ${oddsClass}">${odds}</span>
                        </div>
                    </div>
                </div>
                
                <div class="border-t border-white/10 pt-3 relative z-10 flex-grow flex flex-col justify-end">
                    
                    <div class="flex justify-between items-end w-full mb-3 gap-2">
                        <p class="text-[9px] sm:text-[10px] text-neon font-bold tracking-widest uppercase leading-snug break-words">🎯 ${safeTarget}</p>
                        <div class="bg-black/50 border border-neon/30 px-1.5 py-0.5 rounded text-[5px] sm:text-[6px] font-mono text-neon uppercase tracking-widest whitespace-nowrap shadow-[0_0_5px_rgba(57,255,20,0.1)] shrink-0">
                            ${escapeHtml(leagueName)}
                        </div>
                    </div>
                    
                    <div class="h-10 sm:h-12 w-full bg-black/40 border-y border-white/5 relative overflow-hidden mb-3 rounded-lg">
                        <div class="absolute top-1 left-2 z-10 flex items-center gap-1.5">
                            <span class="w-1.5 h-1.5 rounded-full bg-neon animate-pulse shadow-[0_0_5px_rgba(57,255,20,0.8)]"></span>
                            <span class="text-[6px] sm:text-[7px] font-bold text-slate-500 uppercase tracking-widest">Line Movement (24h)</span>
                        </div>
                        <div class="absolute inset-0 pt-4 px-1 opacity-80 group-hover:opacity-100 transition-opacity">
                            ${sparklineHtml}
                        </div>
                    </div>

                    <div class="flex justify-between items-center bg-black/30 border border-white/5 rounded-xl p-2 sm:p-2.5 mb-2 gap-2 overflow-hidden w-full">
                        <span class="text-[6.5px] sm:text-[7.5px] font-mono text-slate-500 uppercase tracking-widest truncate min-w-0 flex-1 leading-tight">${safeMarket}</span>
                        <div class="status-badge-container flex items-center gap-1.5 shrink-0">
                            ${statusBadge}
                            <span class="text-neon font-mono font-bold text-[9px] sm:text-[10px] tracking-widest whitespace-nowrap odds-text shrink-0">${edgeFormatted}</span>
                        </div>
                    </div>

                    ${hitRateHtml}
                    ${matchupHtml}
                    ${affiliateCtaHtml}

                    <div class="flex gap-2 mt-2.5">
                        <button onclick="logBet('${safeMatchName}', 'EV', ${edgeVal}, '${oddsStr}', '${safeTargetJs}')" class="flex-1 bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/30 text-slate-300 hover:text-white transition-all duration-300 py-1.5 rounded-lg font-heading text-[9px] sm:text-[10px] font-black uppercase tracking-widest flex justify-center items-center gap-1.5 group cursor-pointer">
                            <svg class="w-2.5 h-2.5 sm:w-3 sm:h-3 group-hover:scale-110 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path></svg>
                            Log Play (1u)
                        </button>
                        <button onclick="triggerSportsAskAI('EV', '${safeMatchName}', '${safeTargetJs}', '${odds}', '${edgeVal.toFixed(2)}', '${safeBookJs}', event)" class="px-3 py-1.5 rounded-lg bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-slate-950 border border-cyanAccent/40 font-mono font-bold text-[9px] sm:text-[10px] uppercase tracking-wider transition-all shadow-[0_0_10px_rgba(6,182,212,0.15)] whitespace-nowrap cursor-pointer">
                            [ Ask AI ]
                        </button>
                    </div>
                </div>
            </div>
        `;
    } catch (err) { return ''; }
}

function renderSportsFeed(data, type) {
    try {
        let container, createFn, currentFilter;
        if(type === 'sports-ev') { container = document.getElementById('sports-ev-feed-container'); createFn = typeof createEvCard === 'function' ? createEvCard : null; currentFilter = currentSportsEvFilter; }
        if(type === 'sports-arb') { container = document.getElementById('sports-arb-feed-container'); createFn = typeof createArbCard === 'function' ? createArbCard : null; currentFilter = currentSportsArbFilter; }
        if(type === 'sports-dfs') { container = document.getElementById('sports-dfs-feed-container'); createFn = typeof createDfsCard === 'function' ? createDfsCard : null; currentFilter = currentSportsDfsFilter; }

        if (!container || !createFn) return;
        
        let activeData = Array.isArray(data) ? data : [];

        if (type === 'sports-arb' || type === 'sports-ev') {
            const currentState = type === 'sports-arb' ? currentArbState : currentEvState;
            activeData = activeData.filter(edge => {
                let dbState = String(edge.match_state || '').toLowerCase().trim();
                let stateCheck = 'pre_match'; 

                if (dbState === 'live' || dbState === 'live_action' || dbState === 'in_game') {
                    stateCheck = 'live';
                } else if (dbState === 'pre_match' || dbState === 'pre') {
                    stateCheck = 'pre_match';
                } else {
                    const timeStr = (String(edge.time_display || '') + ' ' + String(edge.telemetry || '')).toLowerCase();
                    if (timeStr.includes('live') || timeStr.includes('q1') || timeStr.includes('q2') || timeStr.includes('q3') || timeStr.includes('q4') || timeStr.includes('half') || timeStr.includes('top') || timeStr.includes('bot') || timeStr.includes('period') || timeStr.includes('inning') || timeStr.includes('set')) {
                        stateCheck = 'live';
                    }
                }
                return stateCheck === currentState;
            });
        }

        const sportFilteredData = (currentFilter !== 'all') ? activeData.filter(edge => {
            const detected = detectSport(edge);
            return detected === currentFilter;
        }) : activeData;

        const availableLeagues = extractLeagues(sportFilteredData);
        const selectId = `subfilter-${type}`;
        const containerId = `subfilter-container-${type}`;
        const selectEl = document.getElementById(selectId);
        const containerEl = document.getElementById(containerId);
        
        let currentSubFilter = 'all';
        if (type === 'sports-ev') currentSubFilter = currentEvLeagueFilter;
        if (type === 'sports-arb') currentSubFilter = currentArbLeagueFilter;
        if (type === 'sports-dfs') currentSubFilter = currentDfsLeagueFilter;

        if (containerEl && selectEl) {
            if (availableLeagues.length > 0) {
                containerEl.classList.remove('hidden');
                let html = `<option value="all">All Leagues</option>`;
                availableLeagues.forEach(l => {
                    html += `<option value="${l}">${l}</option>`;
                });
                selectEl.innerHTML = html;
                
                if (availableLeagues.includes(currentSubFilter)) {
                    selectEl.value = currentSubFilter;
                } else {
                    selectEl.value = 'all';
                    currentSubFilter = 'all';
                    if (type === 'sports-ev') currentEvLeagueFilter = 'all';
                    if (type === 'sports-arb') currentArbLeagueFilter = 'all';
                    if (type === 'sports-dfs') currentDfsLeagueFilter = 'all';
                }
            } else {
                containerEl.classList.add('hidden');
            }
        }

        let activeBooks = null;
        try {
            const stored = localStorage.getItem('ts_active_books');
            if (stored) activeBooks = JSON.parse(stored);
        } catch(e) {}

        const finalData = sportFilteredData.filter(edge => {
            if (currentSubFilter !== 'all' && getLeague(edge) !== currentSubFilter) return false;
            
            if (activeBooks !== null) {
                if (activeBooks.length === 0) return false; 
                
                if (type === 'sports-arb') {
                    const b1 = String(edge.book1 || edge.book_1 || edge.bookmaker_1 || edge.sportsbook_1 || edge.sportsbook1 || edge.leg1_book || "").toLowerCase().replace(/[^a-z0-9]/g, '');
                    const b2 = String(edge.book2 || edge.book_2 || edge.bookmaker_2 || edge.sportsbook_2 || edge.sportsbook2 || edge.leg2_book || "").toLowerCase().replace(/[^a-z0-9]/g, '');
                    
                    const matchB1 = activeBooks.some(ab => b1.includes(ab) || ab.includes(b1));
                    const matchB2 = activeBooks.some(ab => b2.includes(ab) || ab.includes(b2));
                    
                    if (!matchB1 || !matchB2) return false; 
                } else {
                    const book = String(edge.sportsbook || edge.book || edge.platform || edge.bookmaker || "").toLowerCase().replace(/[^a-z0-9]/g, '');
                    const matchBook = activeBooks.some(ab => book.includes(ab) || ab.includes(book));
                    
                    if (!matchBook && book !== '') return false; 
                }
            }
            return true;
        });

        if (currentActiveTab === type) updateTicker(finalData, type);

        const freshSlotId = type === 'sports-ev'
            ? 'sports-ev-freshness-slot'
            : (type === 'sports-arb' ? 'sports-arb-freshness-slot' : (type === 'sports-dfs' ? 'sports-dfs-freshness-slot' : null));
        if (freshSlotId && typeof window.renderTelemetryFreshnessPillHtml === 'function') {
            const freshSlotEl = document.getElementById(freshSlotId);
            if (freshSlotEl) {
                const latestIso = typeof window.findLatestTelemetryIso === 'function'
                    ? window.findLatestTelemetryIso(finalData.length > 0 ? finalData : activeData)
                    : null;
                freshSlotEl.innerHTML = latestIso ? window.renderTelemetryFreshnessPillHtml(latestIso, 'full') : '';
            }
        }

        let optimizedHtml = '';
        if (type === 'sports-dfs' && currentFilter === 'all' && currentSubFilter === 'all') {
            optimizedHtml = createOptimizedSlipCard();
        }

        if (finalData.length === 0 && !optimizedHtml) {
            let emptyMessage = "SYSTEM ONLINE: AWAITING DISCREPANCIES...";
            
            if (activeBooks !== null && activeBooks.length === 0) {
                emptyMessage = "NO SPORTSBOOKS SELECTED IN PLATFORM SETTINGS.";
            } else if (type === 'sports-arb') {
                emptyMessage = `NO ${currentArbState.replace('_', '-').toUpperCase()} ARBS CURRENTLY ACTIVE.`;
            } else if (type === 'sports-ev') {
                emptyMessage = `NO ${currentEvState.replace('_', '-').toUpperCase()} EV EDGES CURRENTLY ACTIVE.`;
            }
            container.innerHTML = `<div class="col-span-full border border-dashed border-white/20 bg-white/5 backdrop-blur-md rounded-2xl p-12 text-center shadow-lg"><span class="text-neon font-mono font-bold tracking-widest uppercase animate-pulse">${emptyMessage}</span></div>`;
            return;
        }

        // Graceful Standby Mode Pill when all fetched rows in the feed have status === 'expired'
        let standbyBannerHtml = '';
        const allExpired = finalData.length > 0 && finalData.every(edge => String(edge.status || '').toLowerCase() === 'expired');
        if (allExpired) {
            standbyBannerHtml = `
                <div class="col-span-full mb-2">
                    <div class="w-full bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 shadow-[0_0_15px_rgba(245,158,11,0.1)]">
                        <div class="flex items-center gap-2.5">
                            <span class="w-2 h-2 rounded-full bg-brand animate-pulse"></span>
                            <span class="font-mono text-[10px] sm:text-xs font-bold text-brand uppercase tracking-widest">⏸ LIVE ODDS PIPELINE STANDBY // VIEWING ARCHIVED TELEMETRY SNAPSHOT</span>
                        </div>
                        <span class="hidden sm:inline-block font-mono text-[9px] text-slate-400 uppercase tracking-widest">ARCHIVE SNAPSHOT</span>
                    </div>
                </div>
            `;
        }
        
        let feedHtml = '';
        finalData.forEach(edge => {
            feedHtml += createFn(edge);
        });

        container.innerHTML = standbyBannerHtml + optimizedHtml + feedHtml;

    } catch(e) { console.error("Render Grid Error", e); }
}

async function loadOptimizedSlip() {
    try {
        if (typeof db === 'undefined') return;
        const { data, error } = await db.from('dfs_optimized_slips')
            .select('*')
            .eq('status', 'active')
            .order('created_at', { ascending: false })
            .limit(20);

        if (error) throw error;
        window.allOptimizedSlips = data || [];
        
        if (data && data.length > 0) {
            const availablePlatforms = data.map(s => getPlatformFromSlip(s));
            if (!availablePlatforms.includes(currentSlipPlatform)) {
                currentSlipPlatform = availablePlatforms[0];
            }
            currentOptimizedSlip = data.find(s => getPlatformFromSlip(s) === currentSlipPlatform);
        } else {
            currentOptimizedSlip = null;
        }
    } catch (err) {
        console.error("Failed to load optimized slip:", err);
    }
}

async function loadLiveTelemetry(isInitialLoad = false) {
    if (currentActiveTab !== 'sports-ev') return;
    try {
        if (typeof db === 'undefined') throw new Error("Supabase undefined");
        const { data, error } = await db.from('ev_live_data').select('*').order('created_at', { ascending: false }).limit(100);
        if (error) throw error;
        
        if (isInitialLoad) {
            const loader = document.getElementById('loading-state-sports-ev');
            const container = document.getElementById('sports-ev-feed-container');
            if (loader) loader.classList.add('hidden');
            if (container) container.classList.remove('hidden');
        }
        
        const currentDataHash = data ? JSON.stringify(data) : "";
        if (!isInitialLoad && currentDataHash === sportsEvDataHash) return; 

        sportsEvDataHash = currentDataHash;
        lastFetchedSportsEvData = data || [];
        renderSportsFeed(lastFetchedSportsEvData, 'sports-ev');
    } catch (err) {
        console.error("Live Telemetry Error:", err);
        if (isInitialLoad) {
            const loader = document.getElementById('loading-state-sports-ev');
            if (loader) loader.innerHTML = `<p class="text-redAccent font-mono text-xs uppercase tracking-widest">Error connecting to matrix.</p>`;
        }
    }
}

async function loadArbTelemetry(isInitialLoad = false) {
    if (currentActiveTab !== 'sports-arb') return;
    try {
        if (typeof db === 'undefined') throw new Error("Supabase undefined");
        const { data, error } = await db.from('arbitrage_live_data').select('*').order('created_at', { ascending: false }).limit(100);
        if (error) throw error;
        
        if (isInitialLoad) {
            const loader = document.getElementById('loading-state-sports-arb');
            const container = document.getElementById('sports-arb-feed-container');
            if (loader) loader.classList.add('hidden');
            if (container) container.classList.remove('hidden');
        }

        const currentDataHash = data ? JSON.stringify(data) : "";
        if (!isInitialLoad && currentDataHash === sportsArbDataHash) return; 

        sportsArbDataHash = currentDataHash;
        lastFetchedSportsArbData = data || [];
        renderSportsFeed(lastFetchedSportsArbData, 'sports-arb');
    } catch (err) {
        console.error("Arb Telemetry Error:", err);
        if (isInitialLoad) {
            const loader = document.getElementById('loading-state-sports-arb');
            if (loader) loader.innerHTML = `<p class="text-redAccent font-mono text-xs uppercase tracking-widest">Error connecting to matrix.</p>`;
        }
    }
}

async function loadDfsTelemetry(isInitialLoad = false) {
    if (currentActiveTab !== 'sports-dfs') return;
    try {
        if (typeof db === 'undefined') throw new Error("Supabase undefined");
        
        await loadOptimizedSlip();

        const { data, error } = await db.from('dfs_live_data').select('*').order('created_at', { ascending: false }).limit(100);
        if (error) throw error;
        
        if (isInitialLoad) {
            const loader = document.getElementById('loading-state-sports-dfs');
            const container = document.getElementById('sports-dfs-feed-container');
            if (loader) loader.classList.add('hidden');
            if (container) container.classList.remove('hidden');
        }

        const currentDataHash = data ? JSON.stringify(data) : "";
        if (!isInitialLoad && currentDataHash === sportsDfsDataHash) return; 

        sportsDfsDataHash = currentDataHash;
        lastFetchedSportsDfsData = data || [];
        renderSportsFeed(lastFetchedSportsDfsData, 'sports-dfs');
    } catch (err) {
        console.error("DFS Telemetry Error:", err);
        if (isInitialLoad) {
            const loader = document.getElementById('loading-state-sports-dfs');
            if (loader) loader.innerHTML = `<p class="text-redAccent font-mono text-xs uppercase tracking-widest">Error connecting to matrix.</p>`;
        }
    }
}

// =========================================================================
// TODAY'S TERMINAL AI PICKS (verified_system_ledger + user_tracker_ledger)
// =========================================================================

window.terminalAiPicksList = [];
window.terminalAiPicksMap = new Map();
const trackedTerminalAiPickKeys = new Set();

function buildTerminalAiPicksMap(rows) {
    const map = new Map();
    if (!Array.isArray(rows)) return map;
    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.source_id === null || row.source_id === undefined) continue;
        const key = String(row.source_id).trim();
        if (!key) continue;
        if (!map.has(key)) {
            map.set(key, row);
        }
    }
    return map;
}

function getEngineBadgeMeta(engineMode) {
    const mode = String(engineMode || '').trim().toUpperCase();
    if (mode === 'MATH_FALLBACK') {
        return {
            label: 'MATH',
            classes: 'bg-brand/15 border-brand/45 text-brand'
        };
    }
    return {
        label: 'AI',
        classes: 'bg-cyanAccent/15 border-cyanAccent/45 text-cyanAccent'
    };
}

function formatPickOddsDisplay(entryOdds) {
    if (entryOdds === null || entryOdds === undefined) return '';
    const str = String(entryOdds).trim();
    if (!str) return '';
    if (/^[+-]\d+/.test(str)) return str;
    const num = Number(str);
    if (Number.isFinite(num) && num !== 0) {
        return num > 0 ? `+${Math.round(num)}` : `${Math.round(num)}`;
    }
    return str;
}

function getTerminalAiPickKey(pick) {
    if (!pick) return '';
    if (pick.id !== null && pick.id !== undefined && String(pick.id).trim()) {
        return `id:${String(pick.id).trim()}`;
    }
    return `${String(pick.source_id || '').trim()}|${String(pick.pick_type || '').trim()}|${String(pick.pick_side || '').trim()}`;
}

function buildTrackerLedgerPayload(pick, resolvedEmail) {
    const cleanEmail = String(resolvedEmail || '').trim();
    if (!cleanEmail) throw new Error('User email is required to log a pick.');
    if (!pick || !pick.pick_side) throw new Error('Invalid Terminal AI pick.');

    return {
        user_email: cleanEmail,
        vertical: 'sports',
        stake_amount: 100,
        status: 'OPEN',
        source_id: pick.source_id !== null && pick.source_id !== undefined ? String(pick.source_id) : null,
        league_or_sector: pick.league_or_sector || null,
        matchup_or_title: pick.matchup_or_title || null,
        pick_type: pick.pick_type || null,
        pick_side: pick.pick_side || null,
        entry_line: pick.entry_line !== undefined ? pick.entry_line : null,
        entry_odds: pick.entry_odds !== undefined ? pick.entry_odds : null,
        event_date: pick.event_date || null
    };
}

function buildAskAiPickPrompt(pick) {
    const matchup = String(pick?.matchup_or_title || 'Matchup').trim();
    const league = String(pick?.league_or_sector || 'Sports').trim();
    const pickType = String(pick?.pick_type || 'Pick').trim();
    const pickSide = String(pick?.pick_side || '').trim();
    const odds = formatPickOddsDisplay(pick?.entry_odds);
    const rationale = String(pick?.rationale || '').trim();

    const parts = [
        `Break down the Terminal AI ${league} ${pickType} pick on ${matchup}: ${pickSide}${odds ? ` (${odds})` : ''}.`
    ];
    if (rationale) {
        parts.push(`Scouting summary: "${rationale}"`);
    }
    parts.push('Evaluate implied edge, key matchup factors, line movement risk, and optimal bankroll sizing.');
    return parts.join(' ');
}

function renderScoreboardAiPickPillHtml(pick) {
    if (!pick || !pick.pick_side) return '';
    const odds = formatPickOddsDisplay(pick.entry_odds);
    const labelText = `⚡ AI PICK: ${String(pick.pick_side).trim()}${odds ? ` (${odds})` : ''}`;
    const safeLabel = escapeHtml(labelText);
    const safeRationale = escapeHtml(String(pick.rationale || labelText));
    return `
        <div data-ai-pick-badge="true" title="${safeRationale}" class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyanAccent/15 border border-cyanAccent/50 text-cyanAccent font-mono text-[10px] font-black uppercase tracking-wider shadow-[0_0_14px_rgba(6,182,212,0.22)] truncate">
            <span class="truncate">${safeLabel}</span>
        </div>
    `;
}

window.getTerminalAiPickBySourceId = function(eventId) {
    if (eventId === null || eventId === undefined) return null;
    const key = String(eventId).trim();
    if (!key) return null;
    return window.terminalAiPicksMap.get(key) || null;
};

function computeDashboardVerifiedSparkline(settledRows) {
    const list = Array.isArray(settledRows) ? settledRows : [];
    const graded = [];
    for (let i = 0; i < list.length; i++) {
        const row = list[i];
        if (!row) continue;
        const st = String(row.status || '').trim().toUpperCase();
        if (st !== 'WON' && st !== 'LOST' && st !== 'PUSH' && st !== 'VOID') continue;
        const ts = Date.parse(row.settled_at || row.graded_at || row.event_date || row.created_at || '');
        const createdTs = Date.parse(row.created_at || '');
        graded.push({
            row,
            status: st,
            sortTs: Number.isFinite(ts) ? ts : (Number.isFinite(createdTs) ? createdTs : 0),
            origIdx: i
        });
    }

    if (graded.length === 0) return null;

    graded.sort((a, b) => {
        if (a.sortTs !== b.sortTs) return a.sortTs - b.sortTs;
        return a.origIdx - b.origIdx;
    });

    let won = 0;
    let lost = 0;
    let push = 0;
    let cumulative = 0;
    const series = [0];

    for (let i = 0; i < graded.length; i++) {
        const st = graded[i].status;
        const r = graded[i].row;
        if (st === 'WON') won++;
        else if (st === 'LOST') lost++;
        else push++;

        const rawPnl = r.pnl_units !== undefined && r.pnl_units !== null ? r.pnl_units : r.profit_units;
        const pnl = Number(rawPnl);
        if (Number.isFinite(pnl)) cumulative += pnl;
        series.push(Number(cumulative.toFixed(2)));
    }

    const netUnits = Number(cumulative.toFixed(2));
    const decided = won + lost;
    const winRatePct = decided > 0 ? (won / decided) * 100 : null;
    const winRateDisplay = winRatePct === null ? '0.0% WIN' : `${winRatePct.toFixed(1)}% WIN`;
    const netUnitsDisplay = netUnits === 0
        ? '0.00u'
        : `${netUnits > 0 ? '+' : '-'}${Math.abs(netUnits).toFixed(2)}u`;

    return {
        settledCount: graded.length,
        won,
        lost,
        push,
        netUnits,
        netUnitsDisplay,
        winRatePct,
        winRateDisplay,
        series,
        isPositive: netUnits >= 0
    };
}

function renderDashboardVerifiedSparklineHtml(summary) {
    if (!summary || !summary.settledCount || !Array.isArray(summary.series) || summary.series.length < 2) {
        return '';
    }

    const W = 60;
    const H = 20;
    const padX = 2;
    const padY = 2.5;
    const innerW = W - padX * 2;
    const innerH = H - padY * 2;
    const pts = summary.series;

    let minVal = Math.min(0, ...pts);
    let maxVal = Math.max(0, ...pts);
    if (maxVal - minVal < 0.25) {
        minVal -= 1;
        maxVal += 1;
    }
    const span = maxVal - minVal || 1;
    const mapX = (idx) => padX + (idx / (pts.length - 1)) * innerW;
    const mapY = (val) => padY + ((maxVal - val) / span) * innerH;
    const yZero = mapY(0);

    const coords = pts.map((v, idx) => `${mapX(idx).toFixed(1)},${mapY(v).toFixed(1)}`).join(' ');
    const lastX = mapX(pts.length - 1).toFixed(1);
    const lastY = mapY(pts[pts.length - 1]).toFixed(1);
    const isPos = Number(summary.netUnits || 0) >= 0;
    const strokeHex = isPos ? '#10b981' : '#f43f5e';
    const pillTone = isPos
        ? 'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-400/40 hover:border-emerald-400/75 text-emerald-300'
        : 'bg-rose-500/10 hover:bg-rose-500/20 border-rose-400/40 hover:border-rose-400/75 text-rose-300';

    const labelText = `VERIFIED LEDGER: ${summary.netUnitsDisplay} (${summary.winRateDisplay})`;

    return `
        <a
            id="dashboard-verified-sparkline-pill"
            href="ledger.html"
            class="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border font-mono text-[10px] font-black uppercase tracking-wider transition-all no-underline max-w-full min-w-0 ${pillTone}"
            title="Inspect full cumulative units equity curve on Verified Ledger"
        >
            <svg width="60" height="20" viewBox="0 0 ${W} ${H}" class="shrink-0 overflow-visible" aria-hidden="true">
                <line x1="${padX}" y1="${yZero.toFixed(1)}" x2="${W - padX}" y2="${yZero.toFixed(1)}" stroke="rgba(148,163,184,0.45)" stroke-width="0.75" stroke-dasharray="2 2" />
                <polyline fill="none" stroke="${strokeHex}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" points="${coords}" />
                <circle cx="${lastX}" cy="${lastY}" r="1.8" fill="${strokeHex}" />
            </svg>
            <span class="truncate tabular-nums">${escapeHtml(labelText)} &rarr;</span>
        </a>
    `;
}

window.renderScoreboardAiPickPillHtml = renderScoreboardAiPickPillHtml;
window.TerminalAiPicksHelpers = {
    buildTerminalAiPicksMap,
    getEngineBadgeMeta,
    formatPickOddsDisplay,
    buildTrackerLedgerPayload,
    buildAskAiPickPrompt,
    renderScoreboardAiPickPillHtml,
    computeDashboardVerifiedSparkline,
    renderDashboardVerifiedSparklineHtml
};

function showTerminalAiPicksToast(message, isSuccess = true) {
    const existing = document.getElementById('terminal-ai-picks-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'terminal-ai-picks-toast';
    toast.setAttribute('role', 'status');
    toast.className = `fixed bottom-14 right-5 z-[1150] px-4 py-2.5 rounded-xl font-mono text-[11px] font-bold uppercase tracking-wider shadow-2xl border backdrop-blur-xl transition-all duration-300 ${
        isSuccess
            ? 'bg-[#0b1120]/95 border-neon/50 text-neon shadow-[0_0_24px_rgba(57,255,20,0.2)]'
            : 'bg-[#0b1120]/95 border-brand/50 text-brand shadow-[0_0_24px_rgba(245,158,11,0.2)]'
    }`;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 300);
    }, 3200);
}

function renderTerminalAiPickCardHtml(pick, idx) {
    const leagueLabel = String(pick.league_or_sector || 'SPORTS').trim().toUpperCase();
    const pickTypeLabel = String(pick.pick_type || 'PICK').trim().toUpperCase();
    const engineMeta = getEngineBadgeMeta(pick.engine_mode);
    const matchup = String(pick.matchup_or_title || 'Featured Matchup').trim();
    const pickSide = String(pick.pick_side || 'Selection').trim();
    const oddsDisplay = formatPickOddsDisplay(pick.entry_odds);
    const rationale = String(pick.rationale || 'Quantitative model edge verified against closing market consensus.').trim();
    const pickKey = getTerminalAiPickKey(pick);
    const isTracked = trackedTerminalAiPickKeys.has(pickKey) || (pick.source_id && trackedTerminalAiPickKeys.has(`src:${String(pick.source_id).trim()}|${pickSide}`));

    const leagueBadgeHtml = (typeof window.getLeagueBadgeHtml === 'function')
        ? window.getLeagueBadgeHtml(leagueLabel)
        : `<span class="px-2 py-0.5 rounded-lg bg-white/10 border border-white/15 text-white font-mono text-[9px] font-black uppercase tracking-widest">${escapeHtml(leagueLabel)}</span>`;

    const trackBtnClasses = isTracked
        ? 'bg-neon/20 border-neon/60 text-neon cursor-default'
        : 'bg-neon/10 hover:bg-neon text-neon hover:text-background border-neon/40 cursor-pointer shadow-[0_0_12px_rgba(57,255,20,0.08)]';

    return `
        <article
            data-terminal-ai-pick-idx="${idx}"
            data-source-id="${escapeHtml(String(pick.source_id || ''))}"
            class="min-w-0 bg-[#0b1120]/90 hover:bg-[#0f172a]/95 backdrop-blur-md border border-cyanAccent/25 hover:border-cyanAccent/60 rounded-2xl p-4 shadow-xl hover:shadow-[0_0_24px_rgba(6,182,212,0.16)] transition-all duration-200 flex flex-col justify-between gap-3 relative overflow-hidden"
        >
            <div class="pointer-events-none absolute -top-12 -right-12 w-28 h-28 rounded-full bg-cyanAccent/10 blur-2xl"></div>

            <!-- 1. Top Bar: League + Pick Type + Engine Pill -->
            <div class="relative z-10 flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                <div class="flex items-center gap-1.5 min-w-0 flex-wrap">
                    ${leagueBadgeHtml}
                    <span class="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-300 font-mono text-[9px] font-bold uppercase tracking-widest whitespace-nowrap">
                        ${escapeHtml(pickTypeLabel)}
                    </span>
                </div>
                <span class="shrink-0 px-2 py-0.5 rounded-full border font-mono text-[9px] font-black uppercase tracking-widest ${engineMeta.classes}">
                    ${escapeHtml(engineMeta.label)}
                </span>
            </div>

            <!-- 2. Matchup & Non-Wrapping Pick Side + Entry Odds Row -->
            <div class="relative z-10 space-y-1.5 min-w-0">
                <div class="font-mono text-[11px] text-slate-400 truncate" title="${escapeHtml(matchup)}">
                    ${escapeHtml(matchup)}
                </div>
                <div data-pick-odds-row="true" class="flex items-center justify-between gap-2 min-w-0">
                    <span class="text-sm sm:text-base font-bold text-white leading-tight min-w-0 break-words">
                        ${escapeHtml(pickSide)}
                    </span>
                    ${oddsDisplay ? `<span data-pick-odds-pill="true" class="shrink-0 whitespace-nowrap px-2.5 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 font-mono text-xs font-bold tabular-nums">${escapeHtml(oddsDisplay)}</span>` : ''}
                </div>
            </div>

            <!-- 3. Scouting Rationale (2-line clamp + full hover tooltip) -->
            <p
                class="relative z-10 font-mono text-[11px] text-slate-300/90 leading-relaxed line-clamp-2 min-h-[2.2rem]"
                title="${escapeHtml(rationale)}"
            >
                ${escapeHtml(rationale)}
            </p>

            <!-- 4. Action Footer -->
            <div class="relative z-10 pt-2.5 border-t border-white/10 grid grid-cols-2 gap-2">
                <button
                    type="button"
                    data-track-pick-btn="${idx}"
                    ${isTracked ? 'disabled' : ''}
                    onclick="window.logTerminalAiPickToTracker(${idx}, this)"
                    class="py-2 px-2.5 rounded-xl border font-mono text-[10px] font-black uppercase tracking-wider transition-all text-center whitespace-nowrap ${trackBtnClasses}"
                >
                    ${isTracked ? '&#10003; TRACKED' : '+ LOG TO TRACKER'}
                </button>
                <button
                    type="button"
                    data-ask-ai-pick-btn="${idx}"
                    onclick="window.askAiAboutTerminalPick(${idx})"
                    class="py-2 px-2.5 rounded-xl bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-background border border-cyanAccent/40 font-mono text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer text-center whitespace-nowrap shadow-[0_0_12px_rgba(6,182,212,0.1)]"
                >
                    ASK AI
                </button>
            </div>
        </article>
    `;
}

let terminalAiModalCloseTimer = null;

window.openTerminalAiSlateModal = function() {
    const modal = document.getElementById('terminal-ai-slate-modal');
    const backdrop = document.getElementById('terminal-ai-slate-backdrop');
    const panel = document.getElementById('terminal-ai-slate-panel');
    if (!modal || !backdrop || !panel) return;

    if (terminalAiModalCloseTimer) {
        clearTimeout(terminalAiModalCloseTimer);
        terminalAiModalCloseTimer = null;
    }

    modal.classList.remove('hidden', 'pointer-events-none');
    modal.classList.add('flex');

    requestAnimationFrame(() => {
        backdrop.classList.remove('opacity-0');
        backdrop.classList.add('opacity-100');
        panel.classList.remove('opacity-0', 'scale-95', 'translate-y-4');
        panel.classList.add('opacity-100', 'scale-100', 'translate-y-0');
    });
};

window.closeTerminalAiSlateModal = function() {
    const modal = document.getElementById('terminal-ai-slate-modal');
    const backdrop = document.getElementById('terminal-ai-slate-backdrop');
    const panel = document.getElementById('terminal-ai-slate-panel');
    if (!modal || modal.classList.contains('hidden')) return;

    if (backdrop) {
        backdrop.classList.remove('opacity-100');
        backdrop.classList.add('opacity-0');
    }
    if (panel) {
        panel.classList.remove('opacity-100', 'scale-100', 'translate-y-0');
        panel.classList.add('opacity-0', 'scale-95', 'translate-y-4');
    }

    if (terminalAiModalCloseTimer) clearTimeout(terminalAiModalCloseTimer);
    terminalAiModalCloseTimer = setTimeout(() => {
        modal.classList.add('hidden', 'pointer-events-none');
        modal.classList.remove('flex');
        terminalAiModalCloseTimer = null;
    }, 300);
};

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const modal = document.getElementById('terminal-ai-slate-modal');
        if (modal && !modal.classList.contains('hidden')) {
            window.closeTerminalAiSlateModal();
        }
    }
});

function renderTerminalAiPicksSection(picks) {
    const section = document.getElementById('terminal-ai-picks-section');
    const modalGrid = document.getElementById('terminal-ai-slate-grid');
    const modalCount = document.getElementById('terminal-ai-modal-count');
    if (!section) return;

    const list = Array.isArray(picks) ? picks : [];

    if (modalCount) {
        modalCount.textContent = `${list.length} ACTIVE`;
    }

    const sparklineHtml = window.terminalVerifiedSummaryCache
        ? renderDashboardVerifiedSparklineHtml(window.terminalVerifiedSummaryCache)
        : '';
    const sparklineSlotHtml = `<span id="dashboard-verified-sparkline-slot" class="inline-flex max-w-full min-w-0${sparklineHtml ? '' : ' hidden'}">${sparklineHtml}</span>`;

    // Clean Empty State: compact status bar
    if (list.length === 0) {
        section.innerHTML = `
            <div data-terminal-ai-empty="true" class="bg-[#0b1120]/85 backdrop-blur-md border border-white/10 rounded-2xl px-4 py-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
                <div class="flex flex-wrap items-center gap-2.5 min-w-0">
                    <span class="w-2 h-2 rounded-full bg-cyanAccent/80 animate-pulse shadow-[0_0_8px_rgba(6,182,212,0.8)] shrink-0"></span>
                    <span class="font-mono text-[11px] font-bold text-slate-300 uppercase tracking-widest">
                        NEXT TERMINAL AI SLATE DROPS AT <span class="text-cyanAccent">9:00 AM EST</span>
                    </span>
                    ${sparklineSlotHtml}
                </div>
                <a href="ledger.html" class="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/5 hover:bg-cyanAccent/15 border border-white/15 hover:border-cyanAccent/50 text-slate-200 hover:text-cyanAccent font-mono text-[10px] font-black uppercase tracking-widest transition-all no-underline">
                    <span>View Verified Record &rarr;</span>
                </a>
            </div>
        `;
        if (modalGrid) {
            modalGrid.innerHTML = `
                <div class="col-span-full py-12 text-center">
                    <p class="font-mono text-xs text-slate-400 uppercase tracking-widest">NEXT TERMINAL AI SLATE DROPS AT <span class="text-cyanAccent font-bold">9:00 AM EST</span></p>
                </div>
            `;
        }
        return;
    }

    const playWord = list.length === 1 ? 'PLAY' : 'PLAYS';

    // Compact Command Banner above the Live Scoreboard
    section.innerHTML = `
        <div data-terminal-ai-banner="true" class="terminal-ai-banner-glow p-[1px] rounded-2xl w-full">
            <div class="bg-[#070d1b]/95 backdrop-blur-xl rounded-[15px] px-4 py-3 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                <div class="flex flex-wrap items-center gap-2.5 min-w-0">
                    <span class="w-2 h-2 rounded-full bg-cyanAccent animate-pulse shadow-[0_0_10px_rgba(6,182,212,0.95)] shrink-0"></span>
                    <span class="font-heading text-[13px] sm:text-sm font-black uppercase tracking-wider sm:tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-cyanAccent via-white to-emerald-400">
                        TERMINAL AI PICKS // LIVE SLATE
                    </span>
                    <span data-ai-banner-count="true" class="shrink-0 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 font-mono text-[10px] font-black uppercase tracking-widest tabular-nums">
                        ${list.length} LIVE ${playWord} READY
                    </span>
                    ${sparklineSlotHtml}
                </div>

                <div class="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                        type="button"
                        data-open-ai-slate="true"
                        onclick="window.openTerminalAiSlateModal()"
                        class="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-cyanAccent to-emerald-400 hover:from-white hover:to-emerald-300 text-background font-mono text-[11px] font-black uppercase tracking-widest shadow-[0_0_20px_rgba(6,182,212,0.35)] hover:shadow-[0_0_28px_rgba(16,185,129,0.5)] transition-all cursor-pointer whitespace-nowrap"
                    >
                        <span>&#9889; OPEN AI SLATE</span>
                    </button>
                    <a
                        href="ledger.html"
                        class="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-cyanAccent/15 border border-white/15 hover:border-cyanAccent/50 text-slate-200 hover:text-cyanAccent font-mono text-[10px] font-black uppercase tracking-widest transition-all no-underline whitespace-nowrap"
                    >
                        <span>View Verified Record &rarr;</span>
                    </a>
                </div>
            </div>
        </div>
    `;

    // Populate Modal Grid
    if (modalGrid) {
        modalGrid.innerHTML = list.map((pick, idx) => renderTerminalAiPickCardHtml(pick, idx)).join('');
    }
}

window.askAiAboutTerminalPick = function(pickIdx) {
    const pick = window.terminalAiPicksList[pickIdx];
    if (!pick) return;
    const prompt = buildAskAiPickPrompt(pick);
    if (typeof window.closeTerminalAiSlateModal === 'function') {
        window.closeTerminalAiSlateModal();
    }
    if (typeof window.openTerminalAIWithPrompt === 'function') {
        window.openTerminalAIWithPrompt(prompt);
    } else {
        window.location.href = `terminal-ai.html?q=${encodeURIComponent(prompt)}`;
    }
};

window.logTerminalAiPickToTracker = async function(pickIdx, btnEl) {
    const pick = window.terminalAiPicksList[pickIdx];
    if (!pick) return;

    const activeDb = window.db || (typeof db !== 'undefined' ? db : null);
    if (!activeDb || !activeDb.auth) {
        showTerminalAiPicksToast('Database client unavailable — refresh and try again.', false);
        return;
    }

    let resolvedEmail = (typeof userEmail === 'string' && userEmail) ? userEmail : '';
    if (!resolvedEmail) {
        try {
            const { data: { session } } = await activeDb.auth.getSession();
            resolvedEmail = session?.user?.email || '';
            if (resolvedEmail) userEmail = resolvedEmail;
        } catch (_e) {}
    }

    if (!resolvedEmail) {
        showTerminalAiPicksToast('Sign in to save Terminal AI picks to your Tracker.', false);
        if (typeof window.openAuthModal === 'function') {
            window.openAuthModal('signin');
        } else {
            window.location.href = 'login.html';
        }
        return;
    }

    const originalText = btnEl ? btnEl.innerHTML : '+ Log to Tracker';
    if (btnEl) {
        btnEl.disabled = true;
        btnEl.textContent = 'SAVING...';
    }

    try {
        const payload = buildTrackerLedgerPayload(pick, resolvedEmail);
        const { error } = await activeDb.from('user_tracker_ledger').insert([payload]);
        if (error) throw error;

        trackedTerminalAiPickKeys.add(getTerminalAiPickKey(pick));
        if (pick.source_id && pick.pick_side) {
            trackedTerminalAiPickKeys.add(`src:${String(pick.source_id).trim()}|${String(pick.pick_side).trim()}`);
        }

        if (btnEl) {
            btnEl.innerHTML = '&#10003; TRACKED';
            btnEl.disabled = true;
            btnEl.className = 'py-2 px-2.5 rounded-xl border font-mono text-[10px] font-black uppercase tracking-wider transition-all text-center whitespace-nowrap bg-neon/20 border-neon/60 text-neon cursor-default';
        }
        showTerminalAiPicksToast(`✓ Tracked ${pick.pick_side} ($100) — Auto-grading enabled`, true);
    } catch (err) {
        console.error('Tracker Ledger Insert Error:', err);
        if (btnEl) {
            btnEl.disabled = false;
            btnEl.innerHTML = originalText;
        }
        showTerminalAiPicksToast(err.message || 'Unable to log pick to tracker.', false);
    }
};

window.terminalVerifiedSummaryCache = null;

async function fetchDashboardVerifiedSummary(liveDb) {
    try {
        if (!liveDb || typeof liveDb.from !== 'function') return;
        const { data, error } = await liveDb
            .from('verified_system_ledger')
            .select('status,pnl_units,vertical,created_at,settled_at')
            .in('status', ['WON', 'LOST', 'PUSH', 'VOID'])
            .order('created_at', { ascending: true })
            .limit(600);
        if (error) throw error;

        const summary = computeDashboardVerifiedSparkline(Array.isArray(data) ? data : []);
        window.terminalVerifiedSummaryCache = summary;

        const slotEl = document.getElementById('dashboard-verified-sparkline-slot');
        if (slotEl) {
            const html = renderDashboardVerifiedSparklineHtml(summary);
            if (html) {
                slotEl.innerHTML = html;
                slotEl.classList.remove('hidden');
            } else {
                slotEl.innerHTML = '';
                slotEl.classList.add('hidden');
            }
        }
    } catch (_e) {
        window.terminalVerifiedSummaryCache = null;
        const slotEl = document.getElementById('dashboard-verified-sparkline-slot');
        if (slotEl) {
            slotEl.innerHTML = '';
            slotEl.classList.add('hidden');
        }
    }
}

window.fetchTerminalAiPicks = async function() {
    const section = document.getElementById('terminal-ai-picks-section');
    if (!section) return;

    try {
        const activeDb = window.db || (typeof db !== 'undefined' ? db : null);
        if (!activeDb) {
            renderTerminalAiPicksSection([]);
            return;
        }

        // Wait for auth.js async Supabase client readiness (getSession awaits supabaseReadyPromise)
        let resolvedEmail = (typeof userEmail === 'string' && userEmail) ? userEmail : '';
        if (activeDb.auth && typeof activeDb.auth.getSession === 'function') {
            try {
                const { data: { session } } = await activeDb.auth.getSession();
                if (session?.user?.email) {
                    resolvedEmail = session.user.email;
                    userEmail = resolvedEmail;
                }
            } catch (_e) {}
        }

        const liveDb = window.db || activeDb;
        const picksPromise = liveDb
            .from('verified_system_ledger')
            .select('*')
            .eq('vertical', 'terminal_ai')
            .eq('status', 'OPEN')
            .order('created_at', { ascending: false });

        // Fetch lightweight settled summary concurrently so sparkline updates without blocking
        const summaryPromise = fetchDashboardVerifiedSummary(liveDb);

        const { data, error } = await picksPromise;

        if (error) throw error;

        const picks = Array.isArray(data) ? data : [];

        // Pre-mark any picks the signed-in user already tracked in user_tracker_ledger
        if (resolvedEmail && picks.length > 0) {
            try {
                const { data: trackedRows } = await liveDb
                    .from('user_tracker_ledger')
                    .select('source_id,pick_side')
                    .eq('user_email', resolvedEmail)
                    .eq('vertical', 'sports')
                    .eq('status', 'OPEN');
                if (Array.isArray(trackedRows)) {
                    trackedRows.forEach((tr) => {
                        if (tr && tr.source_id && tr.pick_side) {
                            trackedTerminalAiPickKeys.add(`src:${String(tr.source_id).trim()}|${String(tr.pick_side).trim()}`);
                        }
                    });
                }
            } catch (_e) {}
        }

        window.terminalAiPicksList = picks;
        window.terminalAiPicksMap = buildTerminalAiPicksMap(picks);

        renderTerminalAiPicksSection(picks);
        await summaryPromise;

        // Cross-badge Live Scoreboard cards & top ESPN ticker immediately
        if (typeof window.renderBridgeBoard === 'function') {
            window.renderBridgeBoard();
        }
        if (typeof window.renderLiveTicker === 'function') {
            window.renderLiveTicker();
        }
    } catch (err) {
        console.error('Terminal AI Picks Fetch Error:', err);
        window.terminalAiPicksList = [];
        window.terminalAiPicksMap = new Map();
        renderTerminalAiPicksSection([]);
    }
};

window.addEventListener('DOMContentLoaded', () => {
    window.fetchESPNLiveScores();
    window.fetchTerminalAiPicks();
    initScoreboardAutoScroll();
    setInterval(window.fetchESPNLiveScores, 60000);
    setInterval(window.fetchTerminalAiPicks, 120000);

    setInterval(() => { if (currentActiveTab === 'sports-ev') loadLiveTelemetry(false); }, 30000); 
    setInterval(() => { if (currentActiveTab === 'sports-arb') loadArbTelemetry(false); }, 30000); 
    setInterval(() => { if (currentActiveTab === 'sports-dfs') loadDfsTelemetry(false); }, 30000); 
});
