/**
 * What can be drafted and traded. Prices are rough and only give the sandbox market a
 * starting point; live games use real prices. `swing` is typical daily movement in percent.
 */
export const SECTORS = [
  'Technology',
  'Communication',
  'Consumer',
  'Staples',
  'Health',
  'Financials',
  'Industrials',
  'Energy',
  'Materials',
  'Real Estate',
  'Utilities',
  'ETF',
] as const;
export type Sector = (typeof SECTORS)[number];

export interface Stock {
  symbol: string;
  name: string;
  sector: Sector;
  price: number;
  swing: number;
}

const DATA: Record<Sector, string> = {
  Technology: `AAPL Apple 230 1.5|MSFT Microsoft 430 1.4|NVDA NVIDIA 135 3|AVGO Broadcom 175 2.6|ORCL Oracle 170 1.9|CRM Salesforce 290 2|AMD AMD 145 3.1|ADBE Adobe 500 2|CSCO Cisco 58 1.2|ACN Accenture 350 1.4|IBM IBM 225 1.3|INTU Intuit 630 1.7|QCOM Qualcomm 165 2.3|TXN Texas Instruments 200 1.7|NOW ServiceNow 940 2.1|AMAT Applied Materials 180 2.5|MU Micron 100 3.2|LRCX Lam Research 75 2.7|KLAC KLA 670 2.5|ADI Analog Devices 220 1.8|INTC Intel 23 2.8|PANW Palo Alto Networks 190 2.3|CRWD CrowdStrike 340 2.9|SNPS Synopsys 510 2|CDNS Cadence Design 300 2|FTNT Fortinet 95 2.3|WDAY Workday 250 2.2|SNOW Snowflake 160 3.4|PLTR Palantir 65 3.9|SHOP Shopify 105 3.3|NET Cloudflare 100 3.5|DDOG Datadog 125 3|ZS Zscaler 190 3|TEAM Atlassian 240 2.9|MDB MongoDB 280 3.9|HUBS HubSpot 690 2.8|DELL Dell 125 3|HPQ HP 36 1.8|HPE Hewlett Packard Enterprise 21 2.1|SMCI Super Micro 40 5.5|ARM Arm 140 3.8|TSM TSMC 190 2.3|ASML ASML 720 2.4|SAP SAP 235 1.6|MRVL Marvell 90 3.3|ON ON Semiconductor 68 3|NXPI NXP 225 2.3|MCHP Microchip 65 2.5|STX Seagate 100 2.4|WDC Western Digital 65 2.7|GLW Corning 47 1.7|OKTA Okta 80 2.8|TWLO Twilio 105 3|DOCU DocuSign 85 2.9|ZM Zoom 82 2.1|U Unity 22 4.6|PATH UiPath 13 3.4|IONQ IonQ 30 7|APP AppLovin 320 4.5|SQ Block 85 3.4`,
  Communication: `GOOGL Alphabet 175 1.8|META Meta 580 2.1|NFLX Netflix 880 2.2|DIS Disney 112 1.6|CMCSA Comcast 43 1.4|T AT&T 22 1.3|VZ Verizon 42 1.2|TMUS T-Mobile 235 1.3|SPOT Spotify 470 2.6|EA Electronic Arts 160 1.4|TTWO Take-Two 185 1.8|RBLX Roblox 55 3.2|PINS Pinterest 31 3|SNAP Snap 11 4.3|RDDT Reddit 145 4.6|ROKU Roku 75 3.6|WBD Warner Bros. Discovery 10 3|LYV Live Nation 130 1.9|MTCH Match Group 32 2.5|NYT New York Times 54 1.6|BIDU Baidu 85 2.6|WMG Warner Music 32 2`,
  Consumer: `AMZN Amazon 205 1.9|TSLA Tesla 340 3.8|HD Home Depot 410 1.4|MCD McDonald's 295 1.1|NKE Nike 76 1.8|LOW Lowe's 270 1.5|SBUX Starbucks 100 1.7|TJX TJX 120 1.1|BKNG Booking 5000 1.7|ABNB Airbnb 135 2.3|UBER Uber 72 2.3|LYFT Lyft 17 3.6|DASH DoorDash 175 2.4|CMG Chipotle 60 1.9|MAR Marriott 280 1.5|HLT Hilton 250 1.4|GM General Motors 55 2.2|F Ford 11 2.2|RIVN Rivian 11 4.8|LCID Lucid 2.5 4.9|TM Toyota 175 1.4|RACE Ferrari 440 1.6|LULU Lululemon 315 2.4|ROST Ross Stores 150 1.4|YUM Yum! Brands 135 1.1|DPZ Domino's 450 1.6|DRI Darden 165 1.4|EBAY eBay 62 1.7|ETSY Etsy 53 3|CHWY Chewy 34 3.1|W Wayfair 45 4.6|CVNA Carvana 250 4.7|RCL Royal Caribbean 235 2.2|CCL Carnival 25 2.7|DKNG DraftKings 42 3|LVS Las Vegas Sands 51 2.1|MGM MGM Resorts 38 2.2|WYNN Wynn Resorts 92 2.2|EXPE Expedia 185 2.2|BABA Alibaba 88 2.7|PDD PDD 115 3.3|MELI MercadoLibre 1950 2.6|NIO NIO 5 4.3|HAS Hasbro 64 1.7|MAT Mattel 19 1.9|CROX Crocs 105 2.7|DECK Deckers 190 2.4|ULTA Ulta Beauty 385 2.1|BBY Best Buy 88 2|GME GameStop 28 5.2|CAVA CAVA 140 3.9|SHAK Shake Shack 130 2.7|DUOL Duolingo 340 3.4|PTON Peloton 9 5.4`,
  Staples: `WMT Walmart 88 1.2|COST Costco 950 1.3|PG Procter & Gamble 172 1|KO Coca-Cola 63 0.9|PEP PepsiCo 162 1|PM Philip Morris 130 1.1|MO Altria 57 1|MDLZ Mondelez 64 1.1|CL Colgate-Palmolive 95 1|TGT Target 130 2|KR Kroger 58 1.3|GIS General Mills 65 1.1|KHC Kraft Heinz 31 1.2|HSY Hershey 175 1.4|STZ Constellation Brands 240 1.3|KDP Keurig Dr Pepper 33 1.1|MNST Monster 54 1.5|EL Estee Lauder 75 2.7|KMB Kimberly-Clark 138 1.1|SYY Sysco 76 1.2|DG Dollar General 77 2.2|DLTR Dollar Tree 70 2.3|CAG Conagra 27 1.2|TSN Tyson Foods 63 1.4|CELH Celsius 28 4|ELF e.l.f. Beauty 125 3.7|CPB Campbell's 45 1.2`,
  Health: `LLY Eli Lilly 780 1.9|UNH UnitedHealth 590 1.6|JNJ Johnson & Johnson 155 1|ABBV AbbVie 178 1.3|MRK Merck 100 1.3|PFE Pfizer 26 1.5|TMO Thermo Fisher 530 1.4|ABT Abbott 117 1.1|DHR Danaher 235 1.4|AMGN Amgen 290 1.4|BMY Bristol Myers Squibb 58 1.5|GILD Gilead 91 1.4|VRTX Vertex 460 1.6|REGN Regeneron 750 1.6|ISRG Intuitive Surgical 540 1.7|SYK Stryker 390 1.3|MDT Medtronic 86 1.2|BSX Boston Scientific 90 1.2|CVS CVS Health 58 1.9|CI Cigna 330 1.6|HUM Humana 290 2.5|MRNA Moderna 42 4.2|BIIB Biogen 160 1.8|NVO Novo Nordisk 105 2.1|AZN AstraZeneca 66 1.4|ZTS Zoetis 176 1.5|HCA HCA Healthcare 325 1.8|DXCM Dexcom 77 2.6|IDXX IDEXX 425 1.9|ILMN Illumina 145 2.8|HIMS Hims & Hers 27 6|TDOC Teladoc 10 4.3|ALGN Align 230 2.6`,
  Financials: `BRK.B Berkshire Hathaway 475 1|JPM JPMorgan 245 1.4|V Visa 312 1.1|MA Mastercard 525 1.1|BAC Bank of America 47 1.6|WFC Wells Fargo 75 1.7|GS Goldman Sachs 600 1.7|MS Morgan Stanley 132 1.7|C Citigroup 70 1.8|AXP American Express 300 1.5|SCHW Schwab 81 1.7|BLK BlackRock 1040 1.4|SPGI S&P Global 515 1.2|MCO Moody's 480 1.3|PYPL PayPal 86 2.3|COIN Coinbase 300 5.3|HOOD Robinhood 36 4.6|SOFI SoFi 15 4|AFRM Affirm 65 5.1|KKR KKR 155 2.2|BX Blackstone 185 1.9|PNC PNC 210 1.5|USB U.S. Bancorp 52 1.6|COF Capital One 185 1.8|PGR Progressive 265 1.4|ALL Allstate 205 1.4|MET MetLife 86 1.5|AIG AIG 76 1.4|CB Chubb 285 1.1|TRV Travelers 262 1.3|CME CME Group 235 1.1|ICE Intercontinental Exchange 160 1.1|NDAQ Nasdaq 82 1.3|FIS FIS 85 1.5|GPN Global Payments 118 1.8|UPST Upstart 75 6.4|MSTR MicroStrategy 380 6.6|NU Nubank 13 2.7`,
  Industrials: `GE GE Aerospace 180 1.7|CAT Caterpillar 390 1.7|BA Boeing 150 2.2|HON Honeywell 230 1.1|UNP Union Pacific 240 1.2|UPS UPS 133 1.6|FDX FedEx 295 1.8|DE Deere 430 1.6|LMT Lockheed Martin 530 1.1|RTX RTX 120 1.2|NOC Northrop Grumman 490 1.2|GD General Dynamics 280 1.1|ETN Eaton 370 1.9|EMR Emerson 130 1.6|MMM 3M 130 1.6|WM Waste Management 225 1|CSX CSX 36 1.3|NSC Norfolk Southern 270 1.4|DAL Delta 64 2.2|UAL United Airlines 95 2.8|AAL American Airlines 14 2.7|LUV Southwest 32 2|GEV GE Vernova 335 2.7|PH Parker Hannifin 700 1.5|ITW Illinois Tool Works 273 1.1|CARR Carrier 77 1.7|OTIS Otis 102 1.1|ROK Rockwell 295 1.7|PWR Quanta 340 2|URI United Rentals 860 2.1|AXON Axon 620 2.6|RKLB Rocket Lab 22 5.8|JOBY Joby Aviation 7 5.4|ADP ADP 300 1|PAYX Paychex 145 1.1|VRT Vertiv 135 3.7|GNRC Generac 190 2.4`,
  Energy: `XOM Exxon Mobil 118 1.4|CVX Chevron 160 1.3|COP ConocoPhillips 108 1.7|SLB SLB 43 1.9|EOG EOG Resources 133 1.6|MPC Marathon Petroleum 157 1.9|PSX Phillips 66 132 1.7|VLO Valero 140 2|OXY Occidental 50 1.8|HAL Halliburton 31 2.1|WMB Williams 58 1.4|KMI Kinder Morgan 28 1.3|DVN Devon 38 2.1|FANG Diamondback 177 2|HES Hess 146 1.5|BKR Baker Hughes 44 1.8|CCJ Cameco 58 3|FSLR First Solar 190 3.2|ENPH Enphase 72 4|PLUG Plug Power 2 6.8|SHEL Shell 65 1.2|BP BP 29 1.5`,
  Materials: `LIN Linde 455 1|SHW Sherwin-Williams 390 1.4|FCX Freeport-McMoRan 44 2.4|NEM Newmont 42 2.2|APD Air Products 330 1.3|ECL Ecolab 247 1.2|NUE Nucor 152 2.1|DOW Dow 44 1.6|DD DuPont 83 1.5|ALB Albemarle 105 3.3|CTVA Corteva 61 1.6|VMC Vulcan 285 1.5|CLF Cleveland-Cliffs 12 3.5|AA Alcoa 45 3.2|GOLD Barrick 17.5 2|MP MP Materials 20 4.1`,
  'Real Estate': `PLD Prologis 117 1.5|AMT American Tower 207 1.4|EQIX Equinix 960 1.5|SPG Simon Property 183 1.2|O Realty Income 57 1|PSA Public Storage 345 1.2|WELL Welltower 137 1.2|DLR Digital Realty 192 1.7|CCI Crown Castle 105 1.4|VICI VICI Properties 32 1|CBRE CBRE 137 1.6|Z Zillow 82 2.9|OPEN Opendoor 2 6.2`,
  Utilities: `NEE NextEra 77 1.5|DUK Duke Energy 115 1|SO Southern 88 1|D Dominion 58 1.2|AEP American Electric Power 98 1|EXC Exelon 39 1.1|SRE Sempra 92 1.2|CEG Constellation 250 3|VST Vistra 160 3.7|PCG PG&E 21 1.4|XEL Xcel Energy 72 1.1|AWK American Water 135 1.2`,
  ETF: `SPY S&P 500 fund 590 0.9|QQQ Nasdaq 100 fund 510 1.2|DIA Dow Jones fund 435 0.8|IWM Small companies fund 238 1.4|VTI Total US market fund 292 0.9|VEA Developed markets fund 49 0.9|VWO Emerging markets fund 45 1|XLK Technology fund 235 1.4|XLF Financials fund 50 1.1|XLE Energy fund 95 1.4|XLV Health care fund 146 0.8|XLY Consumer fund 220 1.3|XLP Staples fund 82 0.7|XLI Industrials fund 142 1|XLU Utilities fund 80 1|XLB Materials fund 95 1.1|SMH Semiconductor fund 245 2.2|SOXX Chip makers fund 215 2.3|ARKK ARK Innovation fund 55 2.7|XBI Biotech fund 98 2|KRE Regional banks fund 65 1.9|ITB Home builders fund 118 1.6|JETS Airlines fund 25 1.8|TAN Solar fund 35 2.8|GLD Gold fund 245 1|SLV Silver fund 28 1.8|USO Oil fund 72 2|TLT Long-term Treasury fund 91 1|IBIT Bitcoin fund 55 3.1|SCHD Dividend fund 29 0.8|KWEB China internet fund 31 2.5|EWJ Japan fund 69 1.1|INDA India fund 53 1`,
};

export const STOCKS: Stock[] = (Object.entries(DATA) as [Sector, string][]).flatMap(
  ([sector, rows]) =>
    rows.split('|').map((row) => {
      const parts = row.split(' ');
      return {
        symbol: parts[0]!,
        name: parts.slice(1, -2).join(' '),
        sector,
        price: Number(parts.at(-2)),
        swing: Number(parts.at(-1)),
      };
    }),
);

const BY_SYMBOL = new Map(STOCKS.map((s) => [s.symbol, s]));

/** The index everything is measured against. */
export const BENCHMARK = 'SPY';

export const findStock = (symbol: string): Stock | undefined => BY_SYMBOL.get(symbol);

export function getStock(symbol: string): Stock {
  const stock = BY_SYMBOL.get(symbol);
  if (!stock) throw new Error(`Unknown symbol: ${symbol}`);
  return stock;
}
