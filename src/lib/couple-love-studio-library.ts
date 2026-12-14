export const LOVE_STUDIO_CATEGORIES = [
  { id: "romantic", label: "Romantic", count: 30 },
  { id: "appreciation", label: "Appreciation", count: 20 },
  { id: "morning", label: "Good morning", count: 15 },
  { id: "evening", label: "Good night", count: 15 },
  { id: "anniversary", label: "Anniversary", count: 20 },
  { id: "birthday", label: "Birthday", count: 15 },
  { id: "encouragement", label: "Encouragement", count: 20 },
  { id: "reconciliation", label: "Forgiveness", count: 15 },
  { id: "scripture", label: "Scripture", count: 20 },
  { id: "just-because", label: "Just because", count: 20 },
] as const;

export type LoveStudioCategory = (typeof LOVE_STUDIO_CATEGORIES)[number]["id"];
export type LoveStudioLayout = "crest" | "letter" | "dawn" | "night" | "frame" | "verse" | "seal" | "ribbon";
export type LoveStudioMotif = "vine" | "ring" | "sun" | "moon" | "olive" | "heart" | "dove" | "star" | "wreath" | "bloom" | "wave" | "cross";

export type LoveStudioTemplateSeed = {
  slug: string;
  category: LoveStudioCategory;
  title: string;
  layout: LoveStudioLayout;
  motif: LoveStudioMotif;
  paper: string;
  ink: string;
  accent: string;
  greeting: string;
  message: string;
  scriptureRef?: string;
  scriptureText?: string;
  closing: string;
};

const LAYOUTS: LoveStudioLayout[] = ["crest", "letter", "dawn", "night", "frame", "verse", "seal", "ribbon"];
const MOTIFS: LoveStudioMotif[] = ["vine", "ring", "sun", "moon", "olive", "heart", "dove", "star", "wreath", "bloom", "wave", "cross"];
const PAPERS = [
  { paper: "#fff8f4", ink: "#2a1a20", accent: "#682d42" },
  { paper: "#682d42", ink: "#fff8f4", accent: "#d6b78a" },
  { paper: "#f3e6d4", ink: "#2a1a20", accent: "#8a6a45" },
  { paper: "#fff8f4", ink: "#682d42", accent: "#c98d9d" },
];

type Line = { title: string; greeting: string; message: string; closing: string; scriptureRef?: string; scriptureText?: string };

const LINES: Record<LoveStudioCategory, Line[]> = {
  romantic: [
    { title: "Still my choice", greeting: "My love", message: "I would choose you again in the ordinary Tuesday, not only on the day we dressed up.", closing: "Yours" },
    { title: "Across the room", greeting: "Beloved", message: "I still look for you first when I walk into a room full of other people.", closing: "Always" },
    { title: "Unhurried", greeting: "My dear", message: "I want an evening with you that is not a task list wearing nicer clothes.", closing: "With love" },
    { title: "Your laugh", greeting: "Sweetheart", message: "Your laugh still rearranges the day. I do not want to get used to it.", closing: "Yours" },
    { title: "The way home", greeting: "My love", message: "Coming home to you is the part of the day I refuse to rush past.", closing: "Always" },
    { title: "Hand in hand", greeting: "Beloved", message: "I like the simple fact of your hand finding mine without a speech.", closing: "With love" },
    { title: "After all this time", greeting: "My dear", message: "Familiarity has not made you smaller to me. It has made you dearer.", closing: "Yours" },
    { title: "A quiet want", greeting: "Sweetheart", message: "I want your company more than I want a perfect plan.", closing: "Always" },
    { title: "Kept", greeting: "My love", message: "You are not a chapter I finished. You are the person I keep choosing.", closing: "With love" },
    { title: "Soft light", greeting: "Beloved", message: "There is a gentleness in you that the busy world does not get to spend.", closing: "Yours" },
    { title: "Near", greeting: "My dear", message: "I do not need a grand gesture. I need you near, and I am saying so.", closing: "Always" },
    { title: "The long look", greeting: "Sweetheart", message: "I still like the way you look at me when you think I am not paying attention.", closing: "With love" },
    { title: "Ours", greeting: "My love", message: "The life we are making is not borrowed from anyone else's picture of romance.", closing: "Yours" },
    { title: "Stay", greeting: "Beloved", message: "If the evening is plain, stay in it with me. That is the romance I mean.", closing: "Always" },
    { title: "Your name", greeting: "My dear", message: "I like saying your name. It still sounds like a person I am glad to know.", closing: "With love" },
    { title: "Counted", greeting: "Sweetheart", message: "I count you as my joy, not as the audience for my accomplishments.", closing: "Yours" },
    { title: "Close", greeting: "My love", message: "Come closer than the calendar. I have been missing you inside our own house.", closing: "Always" },
    { title: "Wonder", greeting: "Beloved", message: "I have not finished being curious about the way you love.", closing: "With love" },
    { title: "Faithful gladness", greeting: "My dear", message: "Loving you is not a mood I wait for. It is a gladness I practice.", closing: "Yours" },
    { title: "The small kiss", greeting: "Sweetheart", message: "I am thinking of the small kiss at the door, and I do not want it to become rare.", closing: "Always" },
    { title: "Beloved on purpose", greeting: "My love", message: "You are loved on purpose today, not by accident between errands.", closing: "With love" },
    { title: "My person", greeting: "Beloved", message: "When the news is loud, you are still the person I want to tell first.", closing: "Yours" },
    { title: "Warm", greeting: "My dear", message: "I love the warmth you bring into a room before you have said anything useful.", closing: "Always" },
    { title: "Chosen", greeting: "Sweetheart", message: "I am not keeping you because it is easier. I am keeping you because it is you.", closing: "With love" },
    { title: "A reserved seat", greeting: "My love", message: "There is a place beside me that I do not offer to the rest of the world.", closing: "Yours" },
    { title: "Slow dance", greeting: "Beloved", message: "If there is no music, we can still take one slow turn in the kitchen.", closing: "Always" },
    { title: "Dearer", greeting: "My dear", message: "The years have edited my pride. They have not edited my desire to be yours.", closing: "With love" },
    { title: "Only you", greeting: "Sweetheart", message: "I am not comparing you with a younger story. I am speaking to the person here.", closing: "Yours" },
    { title: "Held", greeting: "My love", message: "Let me be a place you do not have to perform. I want the real you.", closing: "Always" },
    { title: "This evening", greeting: "Beloved", message: "Tonight I am not asking for a production. I am asking for your attention.", closing: "With love" },
  ],
  appreciation: [
    { title: "I saw it", greeting: "Thank you", message: "I saw the unnoticed work you did today, and I am not going to let it stay unspoken.", closing: "Grateful" },
    { title: "Your steadiness", greeting: "My love", message: "Thank you for being steady when I was scattered. It held the house together.", closing: "With thanks" },
    { title: "The meal", greeting: "Dear one", message: "Thank you for feeding us when you were already tired. I tasted the care in it.", closing: "Grateful" },
    { title: "Listening", greeting: "My love", message: "Thank you for listening all the way to the end of the sentence.", closing: "With thanks" },
    { title: "The errand", greeting: "Dear one", message: "You took the errand I was dreading. I noticed, and I am glad you are my partner.", closing: "Grateful" },
    { title: "Patience", greeting: "My love", message: "Thank you for patience that did not keep a score.", closing: "With thanks" },
    { title: "Courage", greeting: "Dear one", message: "Thank you for telling the truth kindly when a softer lie would have been easier.", closing: "Grateful" },
    { title: "The children", greeting: "My love", message: "Thank you for the way you show up for the people who depend on us.", closing: "With thanks" },
    { title: "My name in your mouth", greeting: "Dear one", message: "Thank you for speaking about me with respect when I am not in the room.", closing: "Grateful" },
    { title: "Repair", greeting: "My love", message: "Thank you for coming back to the conversation instead of winning it.", closing: "With thanks" },
    { title: "A covered shift", greeting: "Dear one", message: "You covered what I could not finish. I do not want that kindness to be invisible.", closing: "Grateful" },
    { title: "Faith", greeting: "My love", message: "Thank you for praying when I had no words left.", closing: "With thanks" },
    { title: "The early start", greeting: "Dear one", message: "You got up first so the morning would be kinder. I saw it.", closing: "Grateful" },
    { title: "Generosity", greeting: "My love", message: "Thank you for sharing what you had without making me earn it.", closing: "With thanks" },
    { title: "The joke", greeting: "Dear one", message: "Thank you for making me laugh in a week that did not deserve it.", closing: "Grateful" },
    { title: "Loyalty", greeting: "My love", message: "Thank you for staying on my side without pretending I am always right.", closing: "With thanks" },
    { title: "The quiet help", greeting: "Dear one", message: "You fixed the thing and did not announce it. I found it, and I am thankful.", closing: "Grateful" },
    { title: "My work", greeting: "My love", message: "Thank you for treating my work as real, even when it does not look impressive.", closing: "With thanks" },
    { title: "Tenderness", greeting: "Dear one", message: "Thank you for a tenderness that did not ask to be repaid tonight.", closing: "Grateful" },
    { title: "Us", greeting: "My love", message: "Thank you for building a life with me instead of a performance of one.", closing: "With thanks" },
  ],
  morning: [
    { title: "Before the day", greeting: "Good morning", message: "Before the day asks anything of you, I want you to know I am glad you woke up beside this life.", closing: "Go gently" },
    { title: "Coffee and you", greeting: "Good morning", message: "The morning is better because you are in it, even if we barely speak before the door.", closing: "With love" },
    { title: "A blessing for the commute", greeting: "Good morning", message: "May the road be uneventful and your mind be lighter than yesterday's worry.", closing: "I am with you" },
    { title: "First light", greeting: "Good morning", message: "I love you in the unpolished hour, before either of us has arranged a face.", closing: "Yours" },
    { title: "Strength for today", greeting: "Good morning", message: "You do not have to carry the whole day before breakfast. I am here for my share.", closing: "Together" },
    { title: "A soft start", greeting: "Good morning", message: "Start slowly if you can. The urgent things can wait for a kind word.", closing: "Love" },
    { title: "I packed a thought", greeting: "Good morning", message: "Take this with you: I am for you today, not keeping a list of your faults.", closing: "Always" },
    { title: "Sun on the table", greeting: "Good morning", message: "If the light finds the table, let it find us grateful before it finds us busy.", closing: "Good morning" },
    { title: "Your work", greeting: "Good morning", message: "May the work in front of you be honest, and may you come home unashamed.", closing: "I am proud of you" },
    { title: "New mercies", greeting: "Good morning", message: "Yesterday's sharpness does not get to write this morning. Mercy is new.", closing: "Peace" },
    { title: "A note on the counter", greeting: "Good morning", message: "Imagine this waiting by the kettle: I love you, and I mean the tired version too.", closing: "Yours" },
    { title: "Walk out loved", greeting: "Good morning", message: "Leave the house loved. You do not have to earn your way back in.", closing: "Come home to me" },
    { title: "Quiet company", greeting: "Good morning", message: "We do not have to fill the morning with talk. Sitting near you is enough.", closing: "Good morning" },
    { title: "For your body", greeting: "Good morning", message: "Be kind to your body today. I need you well more than I need you impressive.", closing: "Love" },
    { title: "The first prayer", greeting: "Good morning", message: "God go before you. I will be praying in the ordinary gaps of my own morning.", closing: "Amen" },
  ],
  evening: [
    { title: "Set it down", greeting: "Good night", message: "Set the day down. You do not have to solve it in the dark.", closing: "Rest" },
    { title: "The house is quiet", greeting: "Good night", message: "The house is quieter now. I am glad the last voice I want is yours.", closing: "Sleep well" },
    { title: "No ledger", greeting: "Good night", message: "We are not taking the argument to bed. The night is for peace, not a verdict.", closing: "I love you" },
    { title: "You were brave", greeting: "Good night", message: "You were brave today in a way nobody clapped for. I saw it. Sleep.", closing: "Good night" },
    { title: "Beside you", greeting: "Good night", message: "I like the sound of you settling. It means the day has brought you back.", closing: "Stay near" },
    { title: "A small mercy", greeting: "Good night", message: "If today was thin, tomorrow can be kinder. You may stop performing now.", closing: "Rest" },
    { title: "Lights out", greeting: "Good night", message: "I am turning my attention toward you and away from the glowing screen.", closing: "Good night" },
    { title: "Covered", greeting: "Good night", message: "You are covered. Not fixed, not graded. Covered, and loved.", closing: "Sleep" },
    { title: "The last kindness", greeting: "Good night", message: "Let the last word between us tonight be a kindness, even a small one.", closing: "I love you" },
    { title: "Dream plainly", greeting: "Good night", message: "Dream without carrying my worries. I will still be here in the morning.", closing: "Good night" },
    { title: "Thankful in the dark", greeting: "Good night", message: "I am thankful for you in the dark, when there is nothing to show anyone.", closing: "Yours" },
    { title: "Unclench", greeting: "Good night", message: "Unclench your jaw. The people you love are safe enough for this hour.", closing: "Rest" },
    { title: "A prayer at the pillow", greeting: "Good night", message: "Lord, give my love sleep. Keep the night from rehearsing every fear.", closing: "Amen" },
    { title: "Until morning", greeting: "Good night", message: "I am not going anywhere before morning. You can let the watch end.", closing: "Good night" },
    { title: "Soft landing", greeting: "Good night", message: "However the day ended, you land here. That is what this bed is for.", closing: "Love" },
  ],
  anniversary: [
    { title: "The vow still stands", greeting: "Happy anniversary", message: "The vow was not a feeling we rented. It is still the ground under this house.", closing: "Still yours" },
    { title: "Another year", greeting: "My love", message: "Another year of choosing the same person. I am not bored. I am grateful.", closing: "Happy anniversary" },
    { title: "What we kept", greeting: "Beloved", message: "We kept faith, and we kept each other, through years that did not applaud.", closing: "With love" },
    { title: "The date", greeting: "My dear", message: "I remember the day we promised. I also remember the Tuesdays that kept the promise.", closing: "Always" },
    { title: "Worn and dear", greeting: "Happy anniversary", message: "Our love looks worn in the right places, like a path we actually walk.", closing: "Yours" },
    { title: "Not a performance", greeting: "My love", message: "We do not need a hall to mark this. We need an honest hour together.", closing: "Happy anniversary" },
    { title: "The ring", greeting: "Beloved", message: "The ring is small. The life it points to has been large enough to change me.", closing: "Still yours" },
    { title: "Years I would repeat", greeting: "My dear", message: "There are years I would repeat only if you were in them. You were.", closing: "With love" },
    { title: "A quieter feast", greeting: "Happy anniversary", message: "If the feast is quiet this year, the covenant is not. I am glad of you.", closing: "Always" },
    { title: "We learned", greeting: "My love", message: "We learned how to repair. That may be the most romantic thing these years produced.", closing: "Yours" },
    { title: "Home", greeting: "Beloved", message: "You are the home I meant when I said I would leave and cleave.", closing: "Happy anniversary" },
    { title: "Grateful for the scar", greeting: "My dear", message: "Some years left a mark. I am grateful we did not let the mark become the whole story.", closing: "Still yours" },
    { title: "The same promise", greeting: "Happy anniversary", message: "I make the same promise without pretending the cost was small.", closing: "With love" },
    { title: "Look at us", greeting: "My love", message: "Look at us: still speaking, still staying, still able to laugh.", closing: "Happy anniversary" },
    { title: "For the next year", greeting: "Beloved", message: "For the next year I will guard kindness as carefully as I guard the date.", closing: "Yours" },
    { title: "Witnesses", greeting: "My dear", message: "The people who stood with us that day would still recognize this love, if they watched a Tuesday.", closing: "Always" },
    { title: "Bread and promise", greeting: "Happy anniversary", message: "We have shared bread and a promise. I do not take either lightly.", closing: "With love" },
    { title: "Older and kinder", greeting: "My love", message: "I want the next year to find us older and kinder, not only older.", closing: "Still yours" },
    { title: "My favorite history", greeting: "Beloved", message: "You are my favorite history and the person I still want across the table.", closing: "Happy anniversary" },
    { title: "Again", greeting: "My dear", message: "If I could stand there again, I would still say yes. I say it now.", closing: "Yours" },
  ],
  birthday: [
    { title: "The day you arrived", greeting: "Happy birthday", message: "The world is better staffed because you were born. I am the one who gets to say it at home.", closing: "With love" },
    { title: "No performance", greeting: "Dear one", message: "You do not have to be delightful for an audience today. Being alive is the gift.", closing: "Happy birthday" },
    { title: "I like your years", greeting: "My love", message: "I like the years on you. They are evidence of a life I am glad to share.", closing: "Yours" },
    { title: "A wish with teeth", greeting: "Happy birthday", message: "I wish you health, a light heart, and one hour that belongs to joy and not to duty.", closing: "Love" },
    { title: "Celebrating you", greeting: "Dear one", message: "Today we celebrate you, not your usefulness. You were a person before you were a helper.", closing: "Happy birthday" },
    { title: "Glad you were born", greeting: "My love", message: "I am glad you were born, and gladder that your life ran into mine.", closing: "With love" },
    { title: "Cake is optional", greeting: "Happy birthday", message: "Cake is optional. Honor is not. You are honored in this house today.", closing: "Yours" },
    { title: "Your name day", greeting: "Dear one", message: "I will say your name today like a blessing, not like a request.", closing: "Happy birthday" },
    { title: "Rest on your birthday", greeting: "My love", message: "If you want quiet more than a party, quiet is a faithful way to celebrate you.", closing: "Love" },
    { title: "The story so far", greeting: "Happy birthday", message: "The story so far has courage in it. I am thankful I get to read the next page with you.", closing: "With love" },
    { title: "Favorite person", greeting: "Dear one", message: "Many people will send a note. I am the one who knows how you take your morning.", closing: "Happy birthday" },
    { title: "A gentle year", greeting: "My love", message: "I am asking God for a gentle year for you, and I will help where a prayer needs hands.", closing: "Yours" },
    { title: "Blow out nothing heavy", greeting: "Happy birthday", message: "Leave the heavy things for another day. This one is allowed to be sweet.", closing: "Love" },
    { title: "Still becoming", greeting: "Dear one", message: "You are not finished, and that is not a criticism. It is a birthday hope.", closing: "Happy birthday" },
    { title: "Mine to cheer", greeting: "My love", message: "It is my joy to cheer for you without needing you to cheer for me first.", closing: "With love" },
  ],
  encouragement: [
    { title: "You can set it down", greeting: "My love", message: "You are carrying more than one person should. Hand me a piece of it.", closing: "I am here" },
    { title: "Not behind", greeting: "Dear one", message: "You are not behind. You are inside a real life, and real lives take the long way.", closing: "Courage" },
    { title: "I believe you", greeting: "My love", message: "I believe you about the hard thing. You do not have to convince me you are tired.", closing: "Rest if you can" },
    { title: "Enough", greeting: "Dear one", message: "You were enough before this task, and you will be enough if it goes slowly.", closing: "Love" },
    { title: "A companion", greeting: "My love", message: "You do not have to be the strong one in every room. With me you can be unfinished.", closing: "I am with you" },
    { title: "Try again smaller", greeting: "Dear one", message: "If the big version failed, try the smaller faithful one. I will not mock the size.", closing: "Together" },
    { title: "Your fear", greeting: "My love", message: "Your fear is allowed in the room. It does not get to drive.", closing: "I am beside you" },
    { title: "Proud", greeting: "Dear one", message: "I am proud of the hidden obedience, not only the visible win.", closing: "Well done" },
    { title: "Tomorrow can wait", greeting: "My love", message: "Tomorrow's problem is not entitled to tonight's sleep.", closing: "Peace" },
    { title: "You are not the failure", greeting: "Dear one", message: "A hard season is not a verdict on your character.", closing: "Hold on" },
    { title: "I will wait", greeting: "My love", message: "I will wait while you find the words. Silence with me is not rejection.", closing: "Take your time" },
    { title: "Borrowed strength", greeting: "Dear one", message: "Borrow my steadiness today. You can return it when yours comes back.", closing: "Yours" },
    { title: "The next right thing", greeting: "My love", message: "You do not need the whole map. Do the next right thing, and I will walk it with you.", closing: "One step" },
    { title: "Seen", greeting: "Dear one", message: "I see the effort that did not get a thank-you at work. Consider this one.", closing: "I see you" },
    { title: "Hope is allowed", greeting: "My love", message: "Hope is allowed even when the evidence is thin. I will hold some of it for you.", closing: "Courage" },
    { title: "Your body is not the enemy", greeting: "Dear one", message: "Be patient with your body. Healing is not laziness.", closing: "Gently" },
    { title: "We have done hard things", greeting: "My love", message: "We have done hard things before. This one does not get to tell us we cannot.", closing: "Together" },
    { title: "A blessing for the anxious hour", greeting: "Dear one", message: "May the anxious hour pass without taking your name with it.", closing: "Peace" },
    { title: "I am not leaving", greeting: "My love", message: "I am not leaving because you are struggling. Struggle is not a reason to withdraw my love.", closing: "Still here" },
    { title: "Light enough", greeting: "Dear one", message: "You do not have to shine. A small faithful light is enough for this house.", closing: "Love" },
  ],
  reconciliation: [
    { title: "I was wrong", greeting: "My love", message: "I was wrong. I am not decorating it. I want to repair what my words did.", closing: "Forgive me" },
    { title: "Come back to me", greeting: "Dear one", message: "The distance is costing us more than the point I was making. Come back.", closing: "I am sorry" },
    { title: "No score", greeting: "My love", message: "I am putting down the score. I would rather have you than a win.", closing: "Peace" },
    { title: "A clean apology", greeting: "Dear one", message: "I hurt you. I am sorry. I will not ask you to comfort me for having said it.", closing: "Forgive me" },
    { title: "Still us", greeting: "My love", message: "A hard hour does not get to rename us. We are still us.", closing: "I love you" },
    { title: "I hear you", greeting: "Dear one", message: "I hear the part I talked over. You can finish it. I will not interrupt.", closing: "I am listening" },
    { title: "Mercy first", greeting: "My love", message: "I am choosing mercy before I choose an explanation.", closing: "Peace" },
    { title: "The door is open", greeting: "Dear one", message: "The door is open. You do not have to arrive with a speech.", closing: "Come in" },
    { title: "I will change the pattern", greeting: "My love", message: "Sorry is the start. I will change the pattern that made the sorry necessary.", closing: "Help me see it" },
    { title: "Not your enemy", greeting: "Dear one", message: "I am not your enemy. I forgot that for an hour. I remember it now.", closing: "Forgive me" },
    { title: "Soft answer", greeting: "My love", message: "I am bringing a soft answer to a conversation I made sharp.", closing: "Peace" },
    { title: "Rebuild", greeting: "Dear one", message: "We can rebuild trust at the speed of truth. I will not rush your heart.", closing: "Patiently" },
    { title: "The olive branch", greeting: "My love", message: "This is an olive branch, not a trap. I want peace more than the last word.", closing: "Yours" },
    { title: "Grace for us", greeting: "Dear one", message: "God has been kinder to me than I was to you. I want to resemble that kindness.", closing: "Forgive me" },
    { title: "Begin again tonight", greeting: "My love", message: "We can begin again tonight without pretending the hurt was small.", closing: "I love you" },
  ],
  scripture: [
    { title: "Love is patient", greeting: "A blessing", message: "I want my love to be patient in the specific way you needed this week.", closing: "Amen", scriptureRef: "1 Corinthians 13:4", scriptureText: "Charity suffereth long, and is kind." },
    { title: "Heirs together", greeting: "My love", message: "We are heirs together of the grace of life. I will not pray against you.", closing: "Amen", scriptureRef: "1 Peter 3:7", scriptureText: "Heirs together of the grace of life." },
    { title: "Two are better", greeting: "Beloved", message: "Two are better than one when the day is heavy. I am the second person on purpose.", closing: "Together", scriptureRef: "Ecclesiastes 4:9", scriptureText: "Two are better than one; because they have a good reward for their labour." },
    { title: "A cord", greeting: "My dear", message: "A threefold cord is our hope: you, me, and the Lord who holds what we cannot.", closing: "Amen", scriptureRef: "Ecclesiastes 4:12", scriptureText: "A threefold cord is not quickly broken." },
    { title: "Kindness of God", greeting: "A blessing", message: "The kindness of God is what I want our kitchen to resemble.", closing: "Peace", scriptureRef: "Ephesians 4:32", scriptureText: "Be ye kind one to another, tenderhearted, forgiving one another." },
    { title: "Clothed", greeting: "My love", message: "Let us put on compassion before we put on the day's armor.", closing: "Amen", scriptureRef: "Colossians 3:12", scriptureText: "Put on therefore, as the elect of God, bowels of mercies, kindness, humbleness of mind." },
    { title: "Rejoice with you", greeting: "Beloved", message: "I will rejoice with you, not only analyze you.", closing: "With joy", scriptureRef: "Romans 12:15", scriptureText: "Rejoice with them that do rejoice, and weep with them that weep." },
    { title: "Peace of Christ", greeting: "A blessing", message: "May the peace of Christ rule the conversation we have been avoiding.", closing: "Amen", scriptureRef: "Colossians 3:15", scriptureText: "Let the peace of God rule in your hearts." },
    { title: "A soft answer", greeting: "My dear", message: "A soft answer is the wisdom I am asking for before I speak again.", closing: "Peace", scriptureRef: "Proverbs 15:1", scriptureText: "A soft answer turneth away wrath." },
    { title: "Dwell with you", greeting: "My love", message: "I want to dwell with you according to knowledge, not according to my hurry.", closing: "Amen", scriptureRef: "1 Peter 3:7", scriptureText: "Dwell with them according to knowledge." },
    { title: "The Lord builds", greeting: "Beloved", message: "Unless the Lord builds the house, our plans are only furniture. I am asking him to build.", closing: "Amen", scriptureRef: "Psalm 127:1", scriptureText: "Except the Lord build the house, they labour in vain that build it." },
    { title: "Steadfast love", greeting: "A blessing", message: "His steadfast love is the pattern I want for the way I stay.", closing: "Always", scriptureRef: "Psalm 136:1", scriptureText: "O give thanks unto the Lord; for he is good: for his mercy endureth for ever." },
    { title: "Bear with me", greeting: "My dear", message: "Bear with me, and I will bear with you. That is a marriage verse if we let it be.", closing: "Together", scriptureRef: "Colossians 3:13", scriptureText: "Forbearing one another, and forgiving one another." },
    { title: "Do not grow weary", greeting: "My love", message: "Do not grow weary in this well-doing of loving one ordinary person well.", closing: "Courage", scriptureRef: "Galatians 6:9", scriptureText: "Let us not be weary in well doing: for in due season we shall reap, if we faint not." },
    { title: "A gentle tongue", greeting: "Beloved", message: "A gentle tongue is a tree of life. I want my words to feed you, not prune you.", closing: "Peace", scriptureRef: "Proverbs 15:4", scriptureText: "A wholesome tongue is a tree of life." },
    { title: "One flesh", greeting: "A blessing", message: "We are no longer arranging two separate victories. We are one flesh learning one peace.", closing: "Amen", scriptureRef: "Genesis 2:24", scriptureText: "They shall be one flesh." },
    { title: "The Lord is near", greeting: "My dear", message: "The Lord is near to the brokenhearted. If that is you tonight, he is nearer than my advice.", closing: "I am here too", scriptureRef: "Psalm 34:18", scriptureText: "The Lord is nigh unto them that are of a broken heart." },
    { title: "Above all", greeting: "My love", message: "Above all, charity. I am putting that above being understood for one evening.", closing: "Amen", scriptureRef: "Colossians 3:14", scriptureText: "Above all these things put on charity, which is the bond of perfectness." },
    { title: "A house of peace", greeting: "Beloved", message: "Let our house be a place where peace is practiced, not only framed on a wall.", closing: "Peace", scriptureRef: "Mark 9:50", scriptureText: "Have peace one with another." },
    { title: "Thanks for you", greeting: "A blessing", message: "I thank God upon every remembrance of you, including the ordinary ones.", closing: "Amen", scriptureRef: "Philippians 1:3", scriptureText: "I thank my God upon every remembrance of you." },
  ],
  "just-because": [
    { title: "No occasion", greeting: "Just because", message: "There is no occasion. I simply did not want the day to pass without telling you.", closing: "Love" },
    { title: "Thinking of you", greeting: "Hello", message: "I thought of you in the middle of an unrelated task, and the task got better.", closing: "Yours" },
    { title: "A small delight", greeting: "My love", message: "This is a small delight with your name on it. Nothing is required in return.", closing: "Just because" },
    { title: "Passing by", greeting: "Dear one", message: "I am passing by your afternoon to leave a kindness on the table.", closing: "Smile" },
    { title: "Unnecessary and true", greeting: "My love", message: "This note is unnecessary, which is why it is worth sending. I love you.", closing: "Always" },
    { title: "For the inbox of your heart", greeting: "Hello", message: "Consider this a kind interruption. You are loved at this exact minute.", closing: "Yours" },
    { title: "No lesson attached", greeting: "Dear one", message: "There is no lesson attached. You are not a project. You are my person.", closing: "Love" },
    { title: "A flower in words", greeting: "My love", message: "If I cannot hand you a flower, let this sentence stand in for one.", closing: "For you" },
    { title: "Midweek", greeting: "Hello", message: "It is the middle of the week and I like you anyway. Especially anyway.", closing: "Yours" },
    { title: "Random on purpose", greeting: "Dear one", message: "This looks random. It is on purpose. I wanted you to feel chosen at an odd hour.", closing: "Love" },
    { title: "Nothing to fix", greeting: "My love", message: "Nothing is wrong. That is the news. I love you when nothing needs fixing.", closing: "Just because" },
    { title: "A pocket note", greeting: "Hello", message: "Put this in your pocket for later: I am glad we belong to each other.", closing: "Yours" },
    { title: "Between errands", greeting: "Dear one", message: "Between errands, here is the point of the errands. It is you.", closing: "Love" },
    { title: "Unscheduled affection", greeting: "My love", message: "Affection that is not on the calendar still counts. Here is some.", closing: "Always" },
    { title: "You crossed my mind", greeting: "Hello", message: "You crossed my mind and I decided not to let you pass without a word.", closing: "Yours" },
    { title: "A plain I love you", greeting: "Dear one", message: "I love you. I am sending it without a paragraph of reasons, because the fact is enough.", closing: "Love" },
    { title: "For no audience", greeting: "My love", message: "Nobody else will see this. That is the pleasure of it.", closing: "Just us" },
    { title: "An ordinary Tuesday", greeting: "Hello", message: "Ordinary Tuesday, extraordinary person. I wanted the record to show it.", closing: "Yours" },
    { title: "Keep this", greeting: "Dear one", message: "Keep this for a thin day: you are wanted, not merely accommodated.", closing: "Love" },
    { title: "Still glad", greeting: "My love", message: "I checked, and I am still glad I married you. This is the whole message.", closing: "Always" },
  ],
};

function slugify(category: string, index: number, title: string) {
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  return `${category}-${index + 1}-${base}`;
}

export const LOVE_STUDIO_TEMPLATES: LoveStudioTemplateSeed[] = LOVE_STUDIO_CATEGORIES.flatMap((category) => {
  const lines = LINES[category.id];
  return lines.map((line, index) => {
    const palette = PAPERS[(index + category.id.length) % PAPERS.length];
    return {
      slug: slugify(category.id, index, line.title),
      category: category.id,
      title: line.title,
      layout: LAYOUTS[(index * 3 + category.count) % LAYOUTS.length],
      motif: MOTIFS[(index * 5 + lines.length) % MOTIFS.length],
      paper: palette.paper,
      ink: palette.ink,
      accent: palette.accent,
      greeting: line.greeting,
      message: line.message,
      scriptureRef: line.scriptureRef,
      scriptureText: line.scriptureText,
      closing: line.closing,
    };
  });
});

export function loveStudioLibraryCounts() {
  const byCategory = Object.fromEntries(LOVE_STUDIO_CATEGORIES.map((category) => [category.id, 0])) as Record<LoveStudioCategory, number>;
  for (const template of LOVE_STUDIO_TEMPLATES) byCategory[template.category] += 1;
  return { total: LOVE_STUDIO_TEMPLATES.length, byCategory };
}
