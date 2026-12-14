import { ACADEMY_CURRICULUM_REST } from "@/lib/couple-academy-curriculum-rest";

export type AcademyLessonSeed = {
  slug: string;
  title: string;
  scriptureRef: string;
  scriptureText: string;
  teaching: string;
  discussion: string[];
  reflectionPrompt: string;
  assignment: string;
  prayers: string[];
};

export type AcademyCourseSeed = {
  slug: string;
  title: string;
  summary: string;
  category: string;
  certificateTitle: string;
  lessons: AcademyLessonSeed[];
};

export function lesson(
  slug: string,
  title: string,
  scriptureRef: string,
  scriptureText: string,
  teaching: string,
  discussion: [string, string, string],
  reflectionPrompt: string,
  assignment: string,
  prayers: [string, string, string],
): AcademyLessonSeed {
  return { slug, title, scriptureRef, scriptureText, teaching, discussion, reflectionPrompt, assignment, prayers };
}

export const ACADEMY_CURRICULUM: AcademyCourseSeed[] = [
  {
    slug: "gods-design-for-marriage",
    title: "God's Design for Marriage",
    summary: "A covenant reading of marriage from creation, promise, and the love of Christ for the church.",
    category: "covenant",
    certificateTitle: "God's Design for Marriage",
    lessons: [
      lesson(
        "covenant-not-contract",
        "A covenant, not a contract",
        "Malachi 2:14",
        "The Lord hath been witness between thee and the wife of thy youth.",
        "A contract keeps score and looks for an exit. A covenant asks two people to be witnessed by God and to stay faithful when feelings change. Malachi rebukes a people who treated the wife of their youth as disposable. The injury was not only personal. God had stood as witness. Christian marriage begins with that seriousness. You do not own one another, and you do not get to rewrite the promise when the week is hard. Covenant does not excuse cruelty. It refuses the habit of keeping one foot outside the door. The work of this lesson is to name the promise you actually made, and to ask whether your ordinary speech still treats that promise as holy.",
        [
          "Where do we treat our marriage more like a contract than a covenant?",
          "What did we promise before God, in our own words?",
          "How can faithfulness be kind this week, not only stubborn?",
        ],
        "Where am I tempted to keep an exit open, and what would repentance look like for me alone?",
        "Write the promise you want to keep this month in one sentence, and read it aloud to each other only if you both choose to.",
        [
          "Lord, make our promise holy again in ordinary days.",
          "Forgive the ways we have kept score.",
          "Teach us faithfulness that is also gentle.",
        ],
      ),
      lesson(
        "one-flesh",
        "One flesh",
        "Genesis 2:24",
        "Therefore shall a man leave his father and his mother, and shall cleave unto his wife: and they shall be one flesh.",
        "One flesh is more than a wedding sentence. Genesis places it after leaving and cleaving. Two lives are joined without either person disappearing. You still have a name, a conscience, and a history. You no longer get to live as if the other person's joy and pain were a side concern. One flesh shows up in money, time, the body, and the way you speak about each other when you are apart. It is not sameness. It is a shared life that tells the truth. When one of you is weary, the marriage is weary. When one of you is honored, the marriage is honored. This lesson asks you to notice one place where you still live as two separate households under one roof.",
        [
          "Where are we still living as two separate households?",
          "What does cleaving look like without losing ourselves?",
          "How do we speak about each other when the other is not in the room?",
        ],
        "What part of my life am I still unwilling to share, and why?",
        "Choose one daily decision this week, such as a meal or an evening, and plan it as one household.",
        [
          "Join us where we have stayed strangers.",
          "Guard us from using oneness to erase one another.",
          "Let our shared life be honest.",
        ],
      ),
      lesson(
        "leaving-and-cleaving",
        "Leaving well",
        "Genesis 2:24",
        "A man shall leave his father and his mother, and shall cleave unto his wife.",
        "Leaving is not contempt for parents. It is a reordering of loyalty. Many marriages stay crowded by old voices: a parent who must approve every choice, a family pattern that is never questioned, or a wound that still sets the temperature of the house. Honor your parents. Do not ask them to be a third spouse. Cleaving is the daily choice to let this marriage be the first human loyalty. That can be tender and costly, especially when family expectations are loud. Talk about what leaving has already required, and what it still requires, without mocking the people who formed you.",
        [
          "Whose voice still outranks our marriage?",
          "How can we honor parents without handing them the covenant?",
          "What pattern from our families do we want to keep, and what do we need to lay down?",
        ],
        "Which family loyalty is hardest for me to reorder, and what fear sits under it?",
        "Agree on one boundary with extended family that protects the marriage and still shows respect.",
        [
          "Give us courage to reorder our loyalties kindly.",
          "Heal what we brought from the houses that raised us.",
          "Let our home have its own peace.",
        ],
      ),
      lesson(
        "honor-not-rank",
        "Honor, not rank",
        "Ephesians 5:21",
        "Submitting yourselves one to another in the fear of God.",
        "Scripture does not hand one spouse a throne. Ephesians begins the household teaching with mutual submission in the fear of God, then describes a husband's love as the self-giving of Christ and a wife's respect as a free response, not a forced silence. Honor is how you use power when you have more of it in a given moment: more words, more money, more energy, more approval from other people. Rank asks who wins. Honor asks who is being cared for. If a verse has been used in your history to frighten or control, say so. The gospel does not baptize domination. It calls both of you to lay power down for the other's good.",
        [
          "Where does one of us carry more power, and how is it being used?",
          "What does mutual submission look like in a real disagreement?",
          "Has Scripture ever been used between us as a weapon?",
        ],
        "When I have the upper hand, do I become kinder or louder?",
        "For one conversation this week, let the person who usually decides ask the other to lead.",
        [
          "Save us from using holy words to win.",
          "Teach the one with more strength to stoop.",
          "Make honor ordinary in our kitchen and our budget.",
        ],
      ),
      lesson(
        "christ-and-the-church",
        "As Christ loved the church",
        "Ephesians 5:25",
        "Husbands, love your wives, even as Christ also loved the church, and gave himself for it.",
        "The measure of married love in Ephesians is not romance as mood. It is Christ giving himself. That verse has been abused when it is read only as a command to endure harm. Christ does not crush the church. He nourishes and cherishes her. The call, for both partners in a Christian marriage, is to ask whether your love moves toward sacrifice or toward convenience. Sacrifice is specific. It gives time, attention, the last word, and the benefit of the doubt. It does not require you to accept abuse or to pretend harm is holy. If safety is in question, seek help outside the argument. Love that looks like Christ protects.",
        [
          "Where is our love convenient instead of self-giving?",
          "What would cherishing look like on an ordinary Tuesday?",
          "How do we tell the difference between sacrifice and being harmed?",
        ],
        "What am I withholding because it would cost me comfort?",
        "Each of you name one concrete way to cherish the other this week, then do it without announcing it as a favor.",
        [
          "Make our love look more like Christ's care than our moods.",
          "Protect us from calling harm a duty.",
          "Give us joy in laying down small advantages.",
        ],
      ),
      lesson(
        "house-on-the-rock",
        "A house on the rock",
        "Matthew 7:24",
        "Whosoever heareth these sayings of mine, and doeth them, I will liken him unto a wise man, which built his house upon a rock.",
        "Jesus ends the Sermon on the Mount with two houses in the same storm. The difference is not the weather. It is whether the words are practiced. A marriage can quote Scripture and still be built on image, hurry, or the need to be right. The rock is obedience in the places nobody applauds: how you repair, how you spend, how you pray, how you tell the truth. Storms will come. Illness, grief, a hard child, a thin paycheck, or a season of distance will test the foundation. This lesson closes the course by asking you to choose one saying of Jesus you will actually do together, not only admire.",
        [
          "What is our house standing on right now?",
          "Which teaching of Jesus do we quote more than we practice?",
          "What storm are we already in, and what obedience would steady us?",
        ],
        "If the storm revealed my foundation today, what would I see?",
        "Pick one practice from this course and keep it for seven days. Tell each other only that you are trying, not that you have arrived.",
        [
          "Build our house on what we do, not only what we say.",
          "Hold us when the storm comes.",
          "Make obedience a shared joy.",
        ],
      ),
    ],
  },
  {
    slug: "art-of-communication",
    title: "The Art of Communication",
    summary: "Learning to listen, tell the truth kindly, and repair with words that build the house.",
    category: "communication",
    certificateTitle: "The Art of Communication",
    lessons: [
      lesson(
        "slow-to-speak",
        "Slow to speak",
        "James 1:19",
        "Let every man be swift to hear, slow to speak, slow to wrath.",
        "James puts hearing first because most marital damage happens in the rush to answer. A quick reply often defends a self-image rather than seeking a person. Slow speech is not silence as punishment. It is room for the other sentence to finish. Wrath feels efficient. It rarely tells the truth cleanly. Before you answer a hard comment, you can ask what was meant. You can also notice the heat in your own body and wait until you can speak without scoring a point. This lesson is practice, not a personality makeover. Swift to hear is a skill you can choose in the next conversation.",
        [
          "When do we answer before we have understood?",
          "What does our anger usually protect?",
          "How can a pause be love instead of withdrawal?",
        ],
        "What am I afraid will happen if I do not speak immediately?",
        "In one conversation today, repeat back what you heard before you add your view.",
        [
          "Slow our tongues without closing our hearts.",
          "Keep wrath from doing our talking.",
          "Make us quick to understand.",
        ],
      ),
      lesson(
        "listening-as-love",
        "Listening as love",
        "Proverbs 18:13",
        "He that answereth a matter before he heareth it, it is folly and shame unto him.",
        "Listening is not waiting for your turn. It is letting your spouse's meaning land before you edit it. Many couples hear a threat in a sentence that was only a worry. Shame follows when we answer the sentence we feared instead of the one that was said. Good listening asks a short question: Do you want help, or do you want company in this? It also refuses the speech that explains the other person to themselves. You can be right about a detail and still fail to love. Set down the defense long enough to learn what the moment feels like from the other chair.",
        [
          "What do we interrupt most often?",
          "How can we tell help from company?",
          "When did feeling heard change a hard day?",
        ],
        "Whose voice in my past makes it hard to stay in a conversation?",
        "Ask one curious question tonight that is not a disguised argument.",
        [
          "Teach us to hear the person, not only the problem.",
          "Heal the shame of being misunderstood.",
          "Give us patience for the whole sentence.",
        ],
      ),
      lesson(
        "truth-and-tenderness",
        "Truth with tenderness",
        "Ephesians 4:15",
        "Speaking the truth in love.",
        "Truth without love becomes a weapon. Love without truth becomes a fog. Ephesians holds them together. You do not have to say every thought that crosses your mind. You do have to refuse quiet resentment that pretends to be peace. Tenderness chooses timing, tone, and aim. The aim is the marriage's health, not a victory. If a truth will humiliate, ask whether it must be said in front of anyone else. Say the hard thing in a way the other person can actually receive. And when you are the one hearing it, do not punish honesty. A house where truth is unsafe will fill with polite distance.",
        [
          "Which do we avoid more, truth or tenderness?",
          "What truth have we delayed until it became bitterness?",
          "How do we want hard words to be delivered in this house?",
        ],
        "Is there a truth I am hiding because I want to be liked?",
        "Share one honest sentence you have postponed, with kindness, and stop there.",
        [
          "Join truth and love in our mouths.",
          "Free us from polite distance.",
          "Let honesty make us safer, not smaller.",
        ],
      ),
      lesson(
        "words-that-build",
        "Words that build",
        "Ephesians 4:29",
        "Let no corrupt communication proceed out of your mouth, but that which is good to the use of edifying.",
        "Corrupt speech in a marriage is not only swearing. It is sarcasm that cuts, jokes at the other's expense, and the daily narration that they are the problem. Edifying speech builds a person up so they can stand. It names what is good without flattery, and it corrects without contempt. You will still need words for disappointment. Those words can describe a behavior and a hope instead of a verdict on someone's character. Notice the last ten things you said about your spouse. Would they build a house? This lesson asks for a change in the soundtrack of the home.",
        [
          "What kind of speech is normal in our kitchen?",
          "Where does humor cost one of us dignity?",
          "Which words from the other still hold us up?",
        ],
        "What sentence do I reach for when I am frustrated, and is it worthy?",
        "Each day this week, name one specific good you saw in the other. Keep it concrete.",
        [
          "Put words of life in our house.",
          "Take contempt out of our jokes.",
          "Let correction build rather than shrink.",
        ],
      ),
      lesson(
        "ask-dont-accuse",
        "Ask instead of accuse",
        "Matthew 7:1",
        "Judge not, that ye be not judged.",
        "Accusation puts your spouse on trial. A question leaves room for a human answer. Jesus' warning about judgment is not a ban on discernment. It is a ban on the posture that sees the speck and misses the log. In marriage the log is often the story you have already decided. Try replacing 'You always' with 'Help me understand.' Ask what they were trying to do before you announce what they meant. Some moments still need a clear no. Even then, accusation is a poor teacher. Curiosity is slower, and it keeps the person in the room with you.",
        [
          "What accusation do we repeat?",
          "What question would have served the last argument better?",
          "How can a clear no stay free of contempt?",
        ],
        "What story have I already decided about my spouse?",
        "Rewrite one recent accusation as a question, and ask it when you are both calm.",
        [
          "Deliver us from the courtroom in our living room.",
          "Give us curiosity before conclusions.",
          "Help us tell the truth without a verdict.",
        ],
      ),
      lesson(
        "silence-and-repair",
        "Silence that repairs",
        "Proverbs 17:27",
        "He that hath knowledge spareth his words.",
        "Some silence is love. It refuses to multiply harm. Some silence is a locked door. The difference is whether you return. A wise pause has a time you come back and a purpose: to understand, to apologize, or to try again. Vanishing for days trains the other person to live without you. Flooding them with words trains them to brace. Spare words when you are flooded. Do not spare presence. Tell your spouse you need a short pause and when you will reopen the conversation. Repair begins when someone goes first without a speech about who started it.",
        [
          "Is our silence a pause or a punishment?",
          "How long is a fair pause in this marriage?",
          "Who usually returns first, and what does that cost them?",
        ],
        "Do I disappear when I am hurt, and what do I hope that will accomplish?",
        "Agree on a simple pause: a phrase, a length of time, and a promise to come back.",
        [
          "Make our quiet a place of wisdom.",
          "Bring us back to each other.",
          "Let the first word of return be gentle.",
        ],
      ),
      lesson(
        "hard-subjects",
        "Talking about hard subjects",
        "Proverbs 15:1",
        "A soft answer turneth away wrath: but grievous words stir up anger.",
        "Money, sex, in-laws, faith, and the children are not side topics. They are the marriage. A soft answer is not weakness. It is strength that refuses to add fuel. Pick a time that is not midnight and not in front of an audience. Name the subject in one sentence. Say what you need, what you fear, and what you are willing to change. Then listen for the same three things. If the talk gets hot, use the pause you agreed on. Hard subjects get easier when they are scheduled instead of sprung as ambushes. You are not trying to finish the whole topic in one night.",
        [
          "Which subject do we avoid until it explodes?",
          "What time and place are fair for a hard talk?",
          "What would a soft answer sound like in our voices?",
        ],
        "What hard subject do I fear because of how it went before?",
        "Schedule twenty minutes this week for one avoided subject. Stop when the time ends, even if it is unfinished.",
        [
          "Give us courage for the subject we dodge.",
          "Keep our words from stirring more anger.",
          "Let unfinished talks still be faithful.",
        ],
      ),
      lesson(
        "blessing",
        "Bless one another",
        "Numbers 6:24",
        "The Lord bless thee, and keep thee.",
        "The priestly blessing is not a technique. It is a way of standing toward someone and asking God to keep them. Married people can learn that posture. Blessing names a hope over your spouse instead of a complaint. It can be spoken at the door, at night, or after a failure. It does not cancel needed truth. It refuses to let criticism be the only liturgy of the house. Write a short blessing in your own words. Use their name. Ask God to keep them in the specific place they are tired or brave. A marriage that blesses becomes a shelter, not only a negotiation.",
        [
          "When did we last speak hope over each other?",
          "What specific keeping does my spouse need from God right now?",
          "How can blessing sit beside honest correction?",
        ],
        "What blessing am I reluctant to speak, and what pride is in the way?",
        "Speak or write a three-line blessing for your spouse this week. Share it only if you wish.",
        [
          "Teach us to bless and not only to assess.",
          "Keep the one I love.",
          "Let our home end the day with mercy.",
        ],
      ),
    ],
  },
  {
    slug: "love-and-emotional-connection",
    title: "Love and Emotional Connection",
    summary: "Staying near each other in ordinary days, with honesty, comfort, and joy.",
    category: "connection",
    certificateTitle: "Love and Emotional Connection",
    lessons: [
      lesson("known-and-loved", "Known and not rejected", "Psalm 139:1", "O Lord, thou hast searched me, and known me.", "To be known by God is safety because his knowing is joined to mercy. Marriage is a smaller echo. Your spouse will learn your temper, your family stories, and the way you go quiet. Connection grows when that knowledge is not used as ammunition later. You do not have to disclose every memory at once. You do have to refuse the performance of a person who is easier to live with than the real one. Tell one true thing about your inner life this week, and receive what is told to you without a fix unless a fix is asked for.", ["Where do we still perform for each other?", "What knowledge of me has been handled gently?", "What would it mean to be known here without being managed?"], "What part of me do I hide because I expect rejection?", "Share one true sentence about your inner life, and let it stand without advice.", ["Search us with kindness.", "Keep our knowledge of each other from becoming a weapon.", "Make this house a safe place to be real."]),
      lesson("turning-toward", "Turning toward", "Song of Solomon 2:14", "Let me see thy countenance, let me hear thy voice.", "The Song asks for a face and a voice. Much of marital distance is a series of small turns away: a phone lifted in the middle of a sentence, a sigh that ends the story, a body aimed at another room. Turning toward is not a grand date. It is looking up. It is asking the second question. It is sitting down when you would rather pass through. You will miss some of these moments. Repair is turning toward after you turned away, without a speech about how busy you were. Practice one deliberate turn each day. Let your face say that this person is not an interruption.", ["When do we turn away without meaning harm?", "What does a welcome look like in our house?", "How do we repair a missed moment?"], "What am I usually protecting when I look away?", "Once a day, put the phone down and give your spouse your face for two minutes.", ["Turn our faces toward each other.", "Forgive the small dismissals.", "Let our voices be welcome."]),
      lesson("comfort", "Learning to comfort", "2 Corinthians 1:4", "Who comforteth us in all our tribulation, that we may be able to comfort them which are in any trouble.", "Comfort is borrowed from the comfort God has given you. It is not a speech that explains the pain away. Many spouses try to shorten sorrow because they cannot bear to watch it. Presence is often the whole gift: a hand, a quiet room, a meal, the words 'I am here.' Ask what comfort looks like before you invent it. Some people want company. Some want practical help. Some want prayer and nothing else. Getting this wrong is not failure if you are willing to be corrected. Comfort also includes telling the truth about your own trouble so the other is not always the strong one.", ["How does each of us want to be comforted?", "Where do we rush to fix what needed company?", "When has God comforted us in a way we can pass on?"], "What sorrow of mine have I not let my spouse near?", "Ask your spouse how they want comfort the next time they are low, and write down their answer.", ["Teach us to comfort without erasing pain.", "Give us presence that does not panic.", "Let us carry one another's trouble before you."]),
      lesson("shared-joy", "Sharing joy", "Romans 12:15", "Rejoice with them that do rejoice, and weep with them that weep.", "Some marriages are better at funerals than at good news. A spouse's joy can stir comparison, or the fear that their happiness does not need you. Rejoicing with them is a spiritual practice. It refuses to shrink their win so you can feel larger. It also refuses to make every happy moment about the marriage's unfinished business. Celebrate specifically. Ask what the good thing means to them. If joy has been scarce, do not fake a festival. Name one small mercy from the week and enjoy it together without improving it. Joy shared is one of the ways a house remembers that life is a gift.", ["Whose good news is harder for us to enjoy?", "What small mercy did we pass by this week?", "How can celebration be simple in our home?"], "When my spouse is glad, what happens in me?", "Name one good thing from this week and enjoy it together for ten unhurried minutes.", ["Teach us to rejoice without comparison.", "Restore joy where it has gone thin.", "Let gratitude be something we share."]),
      lesson("emotional-honesty", "Honest feeling", "Psalm 62:8", "Trust in him at all times; ye people, pour out your heart before him.", "The psalm pours the heart out before God first. That order matters. Your spouse is not your savior and cannot hold every feeling without help. Honesty in marriage still matters. Naming anger, fear, desire, or numbness keeps the house from guessing. Feelings are real. They are not always right about what should happen next. Say 'I feel overlooked' rather than 'You don't love me.' Say 'I am afraid' rather than launching a plan to control the fear. If a feeling is about harm or safety, treat it as information that may need help beyond the two of you. Honesty is a door, not a dump.", ["Which feelings are welcome in our marriage, and which are not?", "How do we talk about fear without blaming?", "What belongs with God or a wise helper before it belongs in an argument?"], "Which feeling do I turn into a character judgment?", "Use one 'I feel' sentence this week that does not end in an accusation.", ["Give us honest hearts and kind mouths.", "Keep us from making each other carry what only you can heal.", "Let truth about our feelings lead to mercy."]),
      lesson("ordinary-closeness", "Closeness on ordinary days", "Acts 2:46", "They, continuing daily with one accord in the temple, and breaking bread from house to house.", "The early church's life was daily, not only festival. Marriage closeness dies in the myth that connection requires a perfect evening. Accord is built in the repeated table, the ride home, the last ten minutes before sleep. You do not need a new personality. You need a few repeated doors: a meal without a screen, a short walk, a prayer of two sentences, a question that is not logistical. Ordinary closeness also respects tiredness. A short, real meeting is better than a postponed ideal. Choose a daily rhythm small enough to survive a hard week, and guard it as you would guard a worship hour.", ["What daily moment could become ours if we protected it?", "What ideal are we waiting for instead of a small rhythm?", "How do we include rest in closeness?"], "Do I withhold ordinary affection until I feel admired?", "Choose one fifteen-minute rhythm for the next seven days and keep it.", ["Meet us in the ordinary.", "Save us from waiting for a perfect evening.", "Make our daily bread a place of peace."]),
    ],
  },
  {
    slug: "resolving-conflict-together",
    title: "Resolving Conflict Together",
    summary: "Facing disagreement without contempt, and learning the way back.",
    category: "conflict",
    certificateTitle: "Resolving Conflict Together",
    lessons: [
      lesson("conflict-is-not-the-enemy", "Conflict is not the enemy", "Proverbs 27:17", "Iron sharpeneth iron; so a man sharpeneth the countenance of his friend.", "Iron on iron is not comfortable. It is useful. A marriage with no disagreement is often a marriage where one person has gone missing. Conflict becomes the enemy only when it turns into contempt, fear, or scorekeeping. The goal is not to win the evening. The goal is two consciences that can tell the truth and still belong. Some differences will not resolve into sameness. You can still decide how you will treat each other inside the difference. Name one recurring disagreement without trying to settle it today. Practice talking about the pattern as partners against the problem, not as opponents.", ["What conflict do we treat as dangerous instead of informative?", "Where has peace been silence?", "How can we stand together against a problem?"], "Do I need to be right in order to feel safe?", "Name one recurring disagreement and describe it as a shared problem in a single sentence.", ["Keep us from fearing every disagreement.", "Sharpen us without cutting one another down.", "Give us courage to stay in the room."]),
      lesson("log-and-speck", "The log and the speck", "Matthew 7:5", "First cast out the beam out of thine own eye; and then shalt thou see clearly to cast out the mote out of thy brother's eye.", "Jesus does not deny the speck. He changes the order. You begin with the beam you can actually move. In marriage the beam is often the tone, the exaggeration, or the old wound you attach to a small event. Self-examination is not self-hatred, and it is not a way to avoid naming real harm. If there is betrayal, danger, or a pattern of control, the speck language must not be used to silence the one who is hurt. For ordinary conflict, start with the sentence 'Here is my part.' Say it before you catalog theirs. Clarity comes after humility, not before.", ["What is my part in our latest friction?", "Where do we use self-blame to avoid a needed truth?", "How do we examine ourselves without contempt?"], "What beam am I still explaining away?", "Write your part in the last disagreement before you mention theirs. Share it if you are willing.", ["Show me my own part first.", "Keep humility from becoming silence about harm.", "Give us clear eyes and gentle hands."]),
      lesson("soft-answer", "A soft answer", "Proverbs 15:1", "A soft answer turneth away wrath: but grievous words stir up anger.", "Volume is not strength. A soft answer can still be firm. It refuses insult, the historical list, and the name that reduces a person to a failure. You can say no, set a limit, and ask for change without grievous words. If you grew up where only shouting was heard, softness may feel like disappearing. It is not. It is choosing words that the other nervous system can actually take in. Practice one sentence you can use when you are angry: 'I need to say this slowly.' Then say the request in a single line. Softness that never tells the truth is not this proverb. Softness that tells the truth can turn a night.", ["What grievous phrase do we reach for?", "What would a firm, soft sentence sound like for us?", "When has gentleness actually changed an argument?"], "Does softness feel like weakness to me, and why?", "Prepare one calm sentence for a topic that usually gets loud, and use it once.", ["Put a watch on our mouths.", "Turn away wrath without turning away truth.", "Make gentleness our strength."]),
      lesson("timing", "The right time", "Ecclesiastes 3:7", "A time to keep silence, and a time to speak.", "Not every true sentence belongs in the minute you think it. Fatigue, hunger, guests, and a child in the doorway are poor counselors. Ecclesiastes does not cancel speech. It locates it. Ask whether this is the hour to keep silence or the hour you have already delayed too long. A good time is when both of you can stay in your bodies and finish a short talk. If you wait for a mood of perfect calm, you may wait forever. Set the time. Keep it brief. Do not ambush, and do not postpone a needed word until bitterness does the talking.", ["What time of day makes us worse talkers?", "What have we postponed past the point of kindness?", "How do we protect a scheduled conversation?"], "Do I ambush, or do I vanish?", "Set a time for one needed conversation and keep it under twenty minutes.", ["Teach us the time to speak and the time to wait.", "Keep our delays from becoming bitterness.", "Guard the hours when we are too tired to love well."]),
      lesson("repair", "The way back", "Matthew 5:23", "First be reconciled to thy brother, and then come and offer thy gift.", "Jesus puts reconciliation before religious display. A gift at the altar does not cover a brother left unreconciled. Repair in marriage is specific. Name what you did, without the word 'but.' Ask what it cost the other person. Say what you will do differently. Do not demand immediate warmth as payment. Trust returns on a slower clock than apology. If you are the one hearing the apology, you may forgive without pretending you are finished hurting. Reconciliation is a road, not a switch. Go first when you can. Leaving the other person to carry the whole distance is its own injury.", ["What does a real apology sound like in our house?", "Where do we add 'but' and take the apology back?", "How can forgiveness be honest about pain that remains?"], "What apology am I still withholding?", "Offer one apology this week that names the deed and the cost, with no defense attached.", ["Lead us back to one another.", "Make our apologies clean.", "Let forgiveness be true and unforced."]),
      lesson("ask-for-help", "Asking for help", "Proverbs 11:14", "In the multitude of counsellors there is safety.", "Some conflicts are larger than two tired people. Safety, betrayal, violence, addiction, or a silence that has lasted months are not homework assignments. Proverbs praises counsel. In this house, counsel must be chosen, not imposed by a curious third party. A pastor or counselor should not be handed your private journals. You may still ask for help with the conflict itself. Agree, if you safely can, on one wise person or a counseling setting. If one of you is afraid, the afraid person may seek help alone. Getting help is not betrayal of the marriage. It can be how the marriage survives.", ["What kind of help would actually be safe for us?", "What have we tried to carry that is too heavy?", "How do we protect our private records if we ask for counsel?"], "What shame keeps me from asking for help?", "If you both agree it is safe, name one person or service you could contact. If it is not safe, one of you may seek help alone.", ["Give us humility to ask for counsel.", "Protect the one who is afraid.", "Surround us with wisdom that does not gossip."]),
    ],
  },
  {
    slug: "financial-unity",
    title: "Financial Unity and Stewardship",
    summary: "Learning to tell the truth about money as stewards, not as rivals.",
    category: "stewardship",
    certificateTitle: "Financial Unity and Stewardship",
    lessons: [
      lesson("gods-belonging", "It belongs to God", "Psalm 24:1", "The earth is the Lord's, and the fulness thereof.", "Money arguments often assume the money is a prize one of you earned the right to control. The psalm starts further back. The earth is the Lord's. A paycheck, a gift, a debt, and a lack are all held inside that sentence. Stewardship is not a mood of guilt. It is the freedom of people who are not owners. You can still budget, save, and say no. You do it as caretakers of what God has put in your hands for a season. This lesson asks you to stop treating money as a scoreboard for whose work counts. Both paid work and unpaid care are part of the household's life.", ["Where do we act like owners instead of stewards?", "Whose work have we treated as the only work that counts?", "What would change if this money is God's first?"], "What does money mean to my sense of safety?", "Say aloud, together, that what you have and what you owe is held before God. Do not solve the budget in the same sitting.", ["Remind us that we are stewards.", "Heal the shame and the pride we attach to money.", "Let our household rest in your ownership."]),
      lesson("one-purse", "One honest purse", "Acts 4:32", "Neither said any of them that ought of the things which he possessed was his own.", "The early believers held goods in a way that astonished the city. Marriage is not that whole community, but it is a school of shared goods. Secret accounts, hidden purchases, and unilateral vows about 'my money' divide the house. Honesty is the first unity. You may still have personal discretion for small gifts or privacy. The amounts and the purpose should be known. Sit down with the real numbers: what comes in, what goes out, what is owed. If the truth is frightening, tell it anyway. A budget built on a story will fail. A budget built on the facts can be kind.", ["What money truth have we not put on the table?", "What small discretion would still feel respectful?", "How do we want decisions above a certain amount to be made?"], "What purchase or debt am I afraid to disclose?", "Write down income, giving, saving, and the main costs you actually have. Share the page with each other.", ["Give us courage to tell the truth about money.", "Unite our purse without humiliating either of us.", "Keep secrets from dividing the house."]),
      lesson("contentment", "Contentment", "1 Timothy 6:6", "Godliness with contentment is great gain.", "Contentment is not pretending a need is not real. It is refusing to let desire set the emotional temperature of the marriage. Advertisements and other families will offer a life that photographs better. Timothy calls godliness with contentment a gain, which means the alternative is a loss even when the cart is full. Talk about the difference between a need, a wise want, and a hunger to be seen as successful. Thank God for one thing you already have before you discuss the next purchase. Contentment leaves room for joy in a simple table.", ["What are we trying to prove with what we buy?", "Which desire is a need, and which is a hunger for status?", "Where has comparison entered our house?"], "What do I think money would finally fix in me?", "Name three things you already have that are enough for today, and thank God for them together.", ["Teach us godliness with contentment.", "Quiet the hunger to be impressive.", "Make our simple table glad."]),
      lesson("generosity", "Open hands", "2 Corinthians 9:7", "God loveth a cheerful giver.", "Giving is part of a Christian household, not a leftover. Paul wants cheer, not pressure. Decide together what you will give to the church and to people in need, in a way that is honest about your real numbers. Generosity also lives inside the marriage: time, forgiveness, and the willingness to let your spouse bless someone without a cross-examination. If giving has been used to control or to hide irresponsibility, name that. Cheerful giving is sober. It does not impress. It trusts God enough to open a hand.", ["What will we give, and is it cheerful or guilty?", "Where has generosity been used to avoid a hard money truth?", "How can we bless someone together this month?"], "Do I grip money because I do not trust God or my spouse?", "Choose one modest gift you will give together, and do it without announcing it for praise.", ["Make us cheerful and honest givers.", "Open our hands without recklessness.", "Let generosity begin at home and move outward."]),
      lesson("debt-and-wisdom", "Debt and wisdom", "Proverbs 22:7", "The borrower is servant to the lender.", "The proverb is a warning, not a sentence of shame. Debt makes a household serve someone else's terms. Some debts are already here. Wisdom tells the truth about them, stops the quiet increase, and makes a patient plan. Do not hide a card. Do not attack the person who is afraid. If one of you is impulsive and the other is anxious, you need a shared rule more than a winner. Agree on a pause before new debt. Ask what the payment is costing your peace. Freedom may be slow. Slowness is still faithfulness.", ["What debt is shaping our choices?", "What rule would keep us from adding more?", "How do we talk about this without shame as a weapon?"], "What fear or desire has led me into obligations I have not named?", "List what is owed and one next payment you will protect. No new debt this week without a shared yes.", ["Free us from hidden obligations.", "Give us a patient plan.", "Keep shame from doing the talking."]),
      lesson("planning-without-fear", "Planning without fear", "Proverbs 21:5", "The thoughts of the diligent tend only to plenteousness; but of every one that is hasty only to want.", "Diligence is steady attention. Haste is how fear shops and how anxiety refuses every risk. A household plan can be simple: give, save a little, cover the need, and leave room for mercy. You do not need a perfect spreadsheet to be faithful. You do need to look at the month before it happens. If money has been a place of panic, pray before you plan, and keep the meeting short. Planning is an act of hope. It says tomorrow belongs to God, and we will meet it awake.", ["What would a simple monthly plan include for us?", "Where does fear make us hasty or frozen?", "How often can we look at money without it becoming a fight?"], "Does planning make me feel controlled or cared for?", "Set a twenty-minute money meeting. End with one decision and a prayer, not with a verdict on each other.", ["Teach us diligence without anxiety.", "Meet us in the month ahead.", "Let our plans leave room for mercy."]),
    ],
  },
  {
    slug: "spiritual-intimacy",
    title: "Spiritual Intimacy and Prayer",
    summary: "Learning to seek God together without pretending, and without forcing one pace.",
    category: "prayer",
    certificateTitle: "Spiritual Intimacy and Prayer",
    lessons: [
      lesson("praying-together", "Praying in the same room", "Matthew 18:20", "Where two or three are gathered together in my name, there am I in the midst of them.", "Praying together can feel awkward if one of you is fluent and the other is shy. Jesus does not require eloquence. He promises presence where two gather in his name. Start smaller than a meeting. Two sentences are enough: thanks, and one request. Do not correct each other's prayers. Do not report private confessions that were not offered. If one of you is not ready, do not force a performance. You can sit together in quiet while one prays aloud, or you can pray at the same time in silence. The aim is shared attention to God, not a display of spirituality.", ["What makes prayer together difficult for us?", "What length of prayer would be honest right now?", "How do we keep prayer from becoming a report on the other person?"], "Am I performing, hiding, or actually talking to God?", "Pray two sentences together once this week. Stop while it is still kind.", ["Meet us when we gather.", "Save us from religious performance.", "Teach the shy voice and gentle the fluent one."]),
      lesson("scripture-at-home", "Scripture in the house", "Deuteronomy 6:7", "Thou shalt teach them diligently unto thy children, and shalt talk of them when thou sittest in thine house.", "Deuteronomy puts the word in the sitting and the walking, not only in a formal hour. A couple can read a short passage without turning it into a class one of you teaches at the other. Read it. Say what stirs you. Ask what it asks of the house. If you have children, this is part of how they learn that faith is normal speech. If you do not, the house still needs that speech. Keep it brief enough to repeat. The goal is not mastery. It is a home where God's word is not a stranger.", ["Where could a short reading actually fit?", "How do we keep one of us from becoming the only teacher?", "What passage has already held our marriage?"], "Do I use Scripture to win, or to listen?", "Read six verses together once this week and each say one sentence about them.", ["Let your word dwell in our ordinary rooms.", "Keep us from using Scripture as a contest.", "Make our house a place where you are named."]),
      lesson("worship-at-home", "Worship that is not a show", "John 4:24", "They that worship him must worship him in spirit and in truth.", "Worship in spirit and truth can happen in a kitchen. It is not a copy of the Sunday service, and it should not embarrass the person who cannot sing. You might thank God out loud, play one hymn and sit with it, or remember the goodness of the week. Truth means you do not pretend a joy you do not have. Spirit means you are not checking a box. If church life is rich and home life never turns toward God, the marriage is thinner than it looks. Choose a form you can both inhabit. Leave room for silence.", ["What form of home worship would not be a performance?", "Where are we pretending spiritually?", "How does Sunday faith show up on Monday?"], "What part of worship do I avoid at home, and why?", "Share one song, psalm, or thanksgiving at home this week with no audience but God.", ["Receive our plain worship.", "Join spirit and truth in our kitchen.", "Let Monday belong to you too."]),
      lesson("confession", "Confession between you", "James 5:16", "Confess your faults one to another, and pray one for another, that ye may be healed.", "James ties confession to prayer and healing. Marriage is a place where some faults should be named, especially those that touch the covenant. Confession is not a dump of every passing thought, and it is not information your spouse must carry alone when the matter needs a pastor or a counselor. Tell the truth about what you did, without managing their reaction. Pray for one another instead of prosecuting. If confession reveals harm that is ongoing, seek help. Healing is the aim. Curiosity about sinful detail is not.", ["What fault touches our covenant and still needs a true sentence?", "What should be confessed to God, and what also to each other?", "How do we pray for one another after a hard truth?"], "What am I managing instead of confessing?", "If it is safe and right, confess one fault that touches the marriage and pray for each other. Do not demand details that would harm.", ["Give us truth that leads to healing.", "Protect us from confession as spectacle.", "Pray us toward mercy."]),
      lesson("intercession", "Standing in the gap", "1 Samuel 12:23", "God forbid that I should sin against the Lord in ceasing to pray for you.", "Samuel refused to stop praying for a people who had disappointed him. Spouses can learn that refusal. Intercession asks God for the other's good when you are pleased with them and when you are not. It is not a way to announce their faults in prayer. Pray for their work, their fear, their walk with God, and their body. Tell them, if they want to hear it, what you asked. Secret scorn cancels the prayer. If you cannot pray kindly yet, ask God to change your heart first and still do not cease.", ["What good am I failing to ask for my spouse?", "How do our prayers about each other sound?", "What fear of theirs can I carry to God?"], "Do my prayers for my spouse sound like love?", "Pray for your spouse by name three times this week, asking for their good.", ["Teach us to intercede without accusation.", "Bless the one I live beside.", "Do not let us cease to pray."]),
      lesson("fasting-together", "Fasting as a couple", "Matthew 6:17", "Thou, when thou fastest, anoint thine head, and wash thy face.", "Jesus expects fasting to be quiet. A couple may fast from food, from a habit, or from noise for a meal, if health allows. Do not turn it into a competition or a public badge. Agree on the reason: guidance, grief, or a renewed hunger for God. If one of you should not fast from food, choose another kind of abstinence together. The point is shared attention, not severity. Break the fast with gratitude, not with a sense of having earned something. Medical needs outrank a spiritual experiment.", ["What could we lay down together for a short time?", "How do we keep this hidden and kind?", "Who must not be pressured about food?"], "Do I want a fast in order to feel superior?", "If it is healthy for both of you, choose one meal or one habit to set down together and give the time to prayer.", ["Meet us in a quiet fast.", "Keep us from display.", "Turn our hunger toward you."]),
      lesson("spiritual-dryness", "When one of you is dry", "Psalm 42:1", "As the hart panteth after the water brooks, so panteth my soul after thee, O God.", "Dryness is not always rebellion. The psalm is full of thirst and questions. If your spouse is far from the warmth they once had, do not prosecute them with your own zeal. Pray. Stay near. Share your own small practices without recruiting them into a project. If you are the dry one, say so without drama and without using dryness as a way to avoid every spiritual conversation. God is not offended by thirst. A marriage gets into trouble when dryness is mocked or when it is used to pull the other off their faith. Walk together at the pace of honesty.", ["How do we treat a dry season in one of us?", "What help is kindness, and what help is pressure?", "How can the one who is thirsty be honest?"], "Am I using my faith, or my lack of it, to control the house?", "Offer companionship this week without a spiritual assignment for the other person.", ["Meet the one who is thirsty.", "Keep us from mocking a dry season.", "Lead us both to the water."]),
      lesson("blessing-your-spouse", "A priestly kindness", "1 Peter 3:7", "Giving honour unto the wife, as unto the weaker vessel, and as being heirs together of the grace of life.", "Peter's phrase has been misheard as an insult. In his world it is a call to honor, and the reason is shared inheritance. You are heirs together of the grace of life. Neither of you is the chaplain who ranks above the other. You can still bless, serve, and pray as people who handle one another as holy. Honor shows up when they are not impressive. If prayers are being hindered by contempt, this verse says so. End this course by treating your spouse as a fellow heir: speak honor, make room for their conscience, and ask God for their life to flourish.", ["Where is contempt hindering our prayers?", "What does honor look like when we are not impressed?", "How do we make room for two consciences?"], "Do I see my spouse as a fellow heir or as my project?", "Speak one sentence of honor to your spouse that is specific and free of advice.", ["Honor the one you gave me.", "Remove contempt from our prayers.", "Remind us we are heirs together."]),
    ],
  },
  ...ACADEMY_CURRICULUM_REST,
];
