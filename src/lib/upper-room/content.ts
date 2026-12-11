/** Original Day 12 Upper Room guide. Wording is copied from the church document and is not rewritten. */

export type UpperRoomSession = {
  hour: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  original: boolean;
  title: string;
  focus: string;
  scriptures: string[];
  points: string[];
};

export const UPPER_ROOM_ORIGINAL_HEADING = "UPPEROOM – 6 HOUR PRAYER GUIDE";

export const ORIGINAL_UPPER_ROOM_SESSIONS: UpperRoomSession[] = [
  {
    hour: 1,
    original: true,
    title: "HOUR 1: LORD, VISIT US! – THE ALTAR OF WORSHIP AND HIS PRESENCE",
    focus: "Returning to the place of genuine worship, hunger, and intimacy with God. We are not seeking His hand before seeking His face.",
    scriptures: ["Exodus 33:12–18", "Habakkuk 3:1–2", "Acts 4:24–31", "Psalm 27:4", "Psalm 63:1–8", "John 4:23–24"],
    points: [
      "Father, we have come to seek Your face. Let our hearts find satisfaction in Your presence.",
      "Lord, let Your presence become our greatest pursuit and our greatest treasure.",
      "Revive our hunger for Your Word, Your Spirit, and Your ways.",
      "Deliver us from spiritual complacency, distractions, and lukewarmness.",
      "Let Shanah City become a dwelling place for Your glory.",
      "Father, show us Your ways and reveal Your glory unto us.",
      "Let every gathering become an encounter that transforms lives.",
    ],
  },
  {
    hour: 2,
    original: true,
    title: "HOUR 2: FATHER, REMEMBER US! – THE ALTAR OF DIVINE REMEMBRANCE",
    focus: "Crying out for divine visitation, remembrance, restoration, and intervention in areas where we need God's hand.",
    scriptures: ["1 Samuel 1:10–20", "1 Chronicles 29:18–19", "Genesis 21:1–2", "Genesis 30:22", "Psalm 106:4–5"],
    points: [
      "Father, remember us according to Your covenant faithfulness.",
      "Visit every area of our lives that has experienced barrenness, stagnation, or prolonged waiting.",
      "Let every season of waiting give way to Your appointed intervention.",
      "Turn situations of reproach into testimonies of Your goodness.",
      "Remember every family, marriage, career, business, and ministry represented in Shanah City.",
      "Remember our prayers, sacrifices, labor, and commitment to Your kingdom.",
      "Let our lives become evidence of Your faithfulness.",
      "Father, restore the joy of salvation and renew our strength.",
    ],
  },
  {
    hour: 3,
    original: true,
    title: "HOUR 3: LORD, ENLARGE US! – THE ALTAR OF JABEZ",
    focus: "Crying out for divine blessing, enlargement, increased influence, opportunities, resources, and kingdom impact.",
    scriptures: ["1 Chronicles 4:9–10", "Genesis 26:12–22", "Isaiah 54:2–3", "Deuteronomy 28:2–12", "Ephesians 3:20"],
    points: [
      "Father, let Your blessings distinguish our lives and let every area of our lives experience the evidence of Your goodness.",
      "Open doors that only Your favor can open. Let our labor produce fruit that brings glory to Your name.",
      "Father, enlarge our territory beyond our present limitations. Enlarge our influence, reach, opportunities, and kingdom impact.",
      "Give Shanah City greater capacity to reach souls and transform lives.",
      "Establish us in the permanent home You have prepared for us. Expand our resources, workforce, facilities, and capacity for service.",
      "Let Your mighty hand rest upon our lives. Go before us in every decision and assignment.",
      "Give us supernatural strength to carry the weight of enlargement. Let everything we build be sustained by Your Spirit.",
      "Preserve us from everything that could derail Your purpose. Keep our hearts from pride, corruption, and compromise.",
      "Preserve our families, marriages, children, and generations. Let our increase never become the source of our downfall.",
      "Give us wisdom to manage every new level of responsibility. Let our enlargement produce joy, peace, and lasting testimonies.",
      "Father, make room for us where there was previously no room. Give us territory where we can flourish and be fruitful.",
    ],
  },
  {
    hour: 4,
    original: true,
    title: "HOUR 4: LORD, INCREASE OUR CAPACITY! – THE ALTAR OF SPIRITUAL EMPOWERMENT",
    focus: "Asking God to enlarge our spiritual capacity, release fresh grace, and empower us for greater assignments.",
    scriptures: ["1 Kings 3:5–13", "2 Kings 2:9–14", "Ephesians 3:14–21", "Isaiah 40:28–31", "Zechariah 4:6–7", "Acts 4:29–31"],
    points: [
      "Father, enlarge our spiritual capacity to carry everything You are preparing for us.",
      "Like Solomon, grant us wisdom and understanding for greater responsibility.",
      "Like Elisha, let there be a fresh measure of grace for the assignments ahead.",
      "Strengthen us with might through Your Spirit in our inner man.",
      "Baptize us afresh with the power of the Holy Spirit.",
      "Give our leaders wisdom, discernment, and supernatural direction.",
      "Raise faithful, committed, and spiritually mature kingdom builders.",
      "Release divine helpers, kingdom partners, and resources for the advancement of Your work.",
      "Let our private lives sustain the public assignments You have entrusted to us.",
      "Give us the strength to remain faithful at every level of enlargement.",
    ],
  },
  {
    hour: 5,
    original: true,
    title: "HOUR 5: LORD, STRETCH FORTH YOUR HAND! – THE ALTAR OF SUPERNATURAL INTERVENTION",
    focus: "Crying out for God's intervention, supernatural manifestations, divine favour, salvation of souls, and advancement of His kingdom.",
    scriptures: ["Nehemiah 1:4–11", "Nehemiah 2:4–8", "2 Chronicles 20:5–17", "Acts 4:24–31", "Matthew 9:37–38", "Isaiah 66:8", "Ezekiel 22:30"],
    points: [
      "Father, stretch forth Your hand to heal, deliver, and demonstrate Your power.",
      "Let signs, wonders, and miracles accompany the preaching of Your Word.",
      "Grant us favour before decision-makers, property owners, and kingdom partners.",
      "Open doors for our permanent church home and provide every resource required.",
      "Raise men and women who will stand in the gap for this generation.",
      "Let salvation break forth in our communities and cities.",
      "Let the hearts of young people turn toward You.",
      "Raise committed workers, intercessors, leaders, and kingdom builders.",
      "Let our church become a centre of transformation, discipleship, and revival.",
      "Let the sick receive healing, the broken experience restoration, and the lost encounter salvation.",
      "Give our leadership divine strategies for every assignment.",
      "Let every opposition to the advancement of Your kingdom give way to Your purpose.",
    ],
  },
  {
    hour: 6,
    original: true,
    title: "HOUR 6: LORD, ESTABLISH US! – THE ALTAR OF THANKSGIVING AND GENERATIONAL IMPACT",
    focus: "Asking God to establish the work of our hands, preserve the fruit of enlargement, and make His purpose evident in our generations.",
    scriptures: ["Psalm 90:12–17", "Ephesians 3:14–21", "Psalm 65:11", "Habakkuk 3:17–19", "Philippians 1:6", "1 Chronicles 29:18–19"],
    points: [
      "Father, establish the work of our hands and let our labor produce lasting fruit.",
      "Let the blessings You release become lasting testimonies.",
      "Establish Shanah City as a house of prayer, worship, discipleship, and transformation.",
      "Let our increase never take our hearts away from You.",
      "Preserve our families, leadership, marriages, and generations.",
      "Establish our church in its permanent home and grant us the grace to fulfil the vision.",
      "Let every purpose You have ordained for our lives and ministry come to fulfilment.",
      "Give us the grace to remain faithful, humble, and obedient in every season.",
      "Let our enlargement produce transformed lives and lasting kingdom impact.",
    ],
  },
];

/** Seventh hour added for tonight. It is editable and is not part of the original six sessions. */
export const DEFAULT_CLOSING_SESSION: UpperRoomSession = {
  hour: 7,
  original: false,
  title: "HOUR 7: LORD, WE THANK YOU — CORPORATE THANKSGIVING, PROPHETIC DECLARATIONS, AND SEALING OUR PRAYERS",
  focus: "Closing the Upper Room with corporate thanksgiving, prophetic declarations, and the sealing of every prayer offered tonight.",
  scriptures: ["Psalm 100:4", "Psalm 65:11", "Philippians 4:6–7", "Numbers 6:24–26", "Jude 1:24–25"],
  points: [
    "Father, we thank You for hearing every prayer offered in this Upper Room.",
    "We declare that Shanah City belongs to You, and that Your presence remains in this house.",
    "We declare expansion, restoration, and fruitfulness over every life represented tonight.",
    "Seal the prayers, the worship, and the commitments of this night by Your Holy Spirit.",
    "Let none of the words spoken here fall to the ground. Bring them to pass in Your time.",
    "Send us out in peace, with faith for 2027 and with love for the people You have given us.",
  ],
};

export function originalPrayerPoints() {
  return ORIGINAL_UPPER_ROOM_SESSIONS.flatMap((session) => session.points);
}

export function sessionTheme(title: string) {
  const separator = title.includes(" – ") ? " – " : " — ";
  const parts = title.split(separator);
  return parts.length > 1 ? parts.slice(1).join(separator) : title;
}
