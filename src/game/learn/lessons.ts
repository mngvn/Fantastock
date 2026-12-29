export interface Lesson {
  id: string;
  title: string;
  summary: string;
  body: string[];
  question: string;
  options: string[];
  /** Index of the right option. */
  answer: number;
  why: string;
}

export const LESSONS: Lesson[] = [
  {
    id: 'share',
    title: 'What a share is',
    summary: 'A small piece of a real company.',
    body: [
      'A company can split its ownership into shares. If it has a million shares and you hold one, you own a millionth of everything it is and everything it earns.',
      'The price is simply what the last buyer and seller agreed on. It moves when people change their minds about what the company will be worth, so good news can still push a price down if everyone expected better.',
      'A low price per share does not make a company cheap. A $10 share in a company with a billion shares values it far higher than a $500 share in a company with a million.',
    ],
    question:
      'Company A trades at $20 with 1 billion shares. Company B trades at $400 with 10 million. Which is worth more?',
    options: ['Company A', 'Company B', 'They are equal'],
    answer: 0,
    why: '$20 times a billion is $20 billion. $400 times ten million is $4 billion.',
  },
  {
    id: 'percent',
    title: 'Think in percent',
    summary: 'Why a $5 move can be huge or nothing.',
    body: [
      'A $5 rise on a $50 stock is 10%. On a $1,000 stock it is half a percent. Percent tells you what happened to your money, so it is how league points work: one point for each percent.',
      'Losses and gains are not mirror images. If a stock falls 50%, it has to double, a gain of 100%, just to get back to where it was.',
      'That is why avoiding a very bad loss often matters more than catching a very good gain.',
    ],
    question: 'A stock falls 20%. How much must it then rise to recover?',
    options: ['20%', '25%', '40%'],
    answer: 1,
    why: '$100 falls to $80. Going from $80 back to $100 is $20 on $80, which is 25%.',
  },
  {
    id: 'orders',
    title: 'Market, limit and stop orders',
    summary: 'Three ways to say when you want to trade.',
    body: [
      'A market order trades straight away at whatever the price is. It is certain to happen, but not at an exact price. Placed overnight, it waits for the opening bell, and the opening price can be a surprise.',
      'A limit order names your price or better. A limit to buy at $95 will never pay more than $95, but if the price does not get there, nothing happens.',
      'A stop order wakes up when the price crosses a line. People use a stop below the current price to sell automatically if things go wrong. If the stock opens far below your stop, you get the opening price, not the stop price.',
    ],
    question:
      'Your stop to sell is at $90. Bad news overnight, and the stock opens at $80. What do you get?',
    options: ['About $90', 'About $80', 'Nothing, the order is cancelled'],
    answer: 1,
    why: 'A stop turns into a sale at the next available price. There were no trades at $90 to fill it.',
  },
  {
    id: 'spread',
    title: 'Do not put it all on one',
    summary: 'What diversification can and cannot do.',
    body: [
      'Any single company can have a terrible year for reasons nobody saw coming. Hold twenty unrelated ones and a single disaster costs you about a twentieth of your money.',
      'It only works if the companies are different. Ten software companies tend to fall on the same day, which is why your automatic drafts here never take a fourth stock from one sector.',
      'It cannot protect you when the whole market falls. Nothing you own in stocks will.',
    ],
    question: 'Which group is spread out best?',
    options: [
      'Five chip makers',
      'A bank, a drug maker, a shop, an oil company and a chip maker',
      'Five companies with prices under $20',
    ],
    answer: 1,
    why: 'Different businesses depend on different things, so they are less likely to fall together.',
  },
  {
    id: 'index',
    title: 'The benchmark',
    summary: 'Why everything is compared with the S&P 500.',
    body: [
      'The S&P 500 follows about 500 of the largest American companies, weighted by size. A fund such as SPY owns all of them in one purchase.',
      'It is the fairest question to ask of any strategy: would I have done better doing nothing clever? In most years, most professional fund managers do worse than the index after their fees.',
      'Your practice portfolio is drawn next to what the same money would be worth in the S&P 500. Making 8% feels good until you see that the index made 12%.',
    ],
    question: 'You made 6% this year and the S&P 500 made 10%. What did your choices add?',
    options: ['They added 6%', 'They added 16%', 'They cost you about 4%'],
    answer: 2,
    why: 'Holding the index would have earned 10%, so picking cost you the difference.',
  },
  {
    id: 'swing',
    title: 'Volatility',
    summary: 'Some stocks walk. Some leap.',
    body: [
      'Volatility is how much a price tends to move, in either direction. A drinks company might move 1% on a normal day. A young technology company might move 5%.',
      'Volatile stocks are not better or worse. They are wider. In a fantasy week, a wide stock can win your matchup or lose it.',
      'If you are the favourite, steady starters protect your lead. If you are the underdog, you want the wildest ones you have.',
    ],
    question: 'You are 12 points behind on Sunday with one lineup change left. Who should start?',
    options: [
      'A steady utility company',
      'A stock that often moves 8% in a week',
      'It makes no difference',
    ],
    answer: 1,
    why: 'A steady stock almost never makes up 12 points. A wild one might, and you lose nothing extra by missing.',
  },
  {
    id: 'short',
    title: 'Going short',
    summary: 'Betting that a price will fall.',
    body: [
      'Someone who shorts a stock borrows shares, sells them, and hopes to buy them back cheaper. If the price falls, the difference is profit.',
      'The danger is that a price can only fall to zero but can rise without limit, so losses on a short have no ceiling.',
      'In your league, the short slot earns a point for each percent the stock falls and loses one for each percent it rises. One slot, once a week, is the safest place to learn how it feels.',
    ],
    question:
      'You short a stock at $50 and it rises to $125. How much have you lost for each share?',
    options: ['$50', '$75', '$125'],
    answer: 1,
    why: 'You sold at $50 and must buy back at $125. You lost more than the stock was worth when you started.',
  },
  {
    id: 'sectors',
    title: 'Sectors',
    summary: 'Companies that rise and fall together.',
    body: [
      'Companies in the same line of work face the same weather. When oil gets expensive, energy companies earn more and airlines pay more.',
      'Some sectors follow the economy closely, such as travel, shops and banks. Others sell what people buy in any year, such as food, medicine and electricity, and tend to fall less in bad times.',
      'Before you stack your lineup with one sector, ask what single headline would hurt all of them.',
    ],
    question: 'Which sector usually holds up best when people cut back on spending?',
    options: ['Consumer', 'Staples', 'Industrials'],
    answer: 1,
    why: 'Staples are groceries, soap and drinks. People keep buying them.',
  },
  {
    id: 'earnings',
    title: 'Earnings season',
    summary: 'Four times a year, companies show their homework.',
    body: [
      'Every quarter, listed companies report what they sold and what they kept. Most report within a few weeks of each other, and prices can jump 10% overnight.',
      'What moves the price is the surprise. A company can report record profits and fall, because investors had hoped for even more or did not like the forecast.',
      'Reports usually arrive before the opening bell or after the close, so the move has already happened by the time you can trade on it.',
    ],
    question:
      'A company reports its best quarter ever and the stock falls 7%. What is the likeliest reason?',
    options: [
      'The market made a mistake',
      'Investors had expected even more',
      'Record profits always lower a price',
    ],
    answer: 1,
    why: 'Expectations were already in the price. Only the difference from them is news.',
  },
  {
    id: 'time',
    title: 'Time and compounding',
    summary: 'The quiet part that matters most.',
    body: [
      'Money that grows 7% a year doubles in about ten years, then doubles again in the next ten. The second doubling is bigger than the first, because the gains earn gains too.',
      'A league season is six weeks. Over six weeks prices are mostly noise, which makes for good sport and poor evidence. Do not mistake a winning season for a method.',
      'Everything in Fantastock uses pretend money. It is a game, and it is not advice about what to do with real savings.',
    ],
    question: 'Roughly what does $1,000 become after 30 years of growing 7% a year?',
    options: ['$3,100', '$7,600', '$2,100'],
    answer: 1,
    why: 'It doubles about three times: $2,000, $4,000, then close to $8,000. The exact figure is $7,612.',
  },
];
