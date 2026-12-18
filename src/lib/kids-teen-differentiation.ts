// Teaching bands within one classroom; these are not enrollment or permission rules.
export const TEENS_CURRICULUM_LABEL = "Teens (12–19)";
export const TEEN_BANDS = ["12–14", "15–17", "18–19"] as const;
export type TeenApplication = {
  ages: (typeof TEEN_BANDS)[number];
  discussion: string;
  activity: string;
  weeklyChallenge: string;
  takeHome: string;
};
export type TeenDifferentiation = {
  coreTruth: string;
  facilitation: string;
  applications: TeenApplication[];
};
const weekly: Record<string, { coreTruth: string; applications: readonly (readonly [string, string, string, string])[] }> = {
  "2027-01-03": {
    coreTruth: "God's image gives every person dignity; our value does not depend on popularity, appearance or performance.",
    applications: [
      ["What happens when a classmate is judged by looks or likes? How does Genesis 1:27 change that?","Make a two-column identity card: what people say / what God says. Choose one kind response to exclusion.","Encourage an overlooked person this week without posting about it.","Ask what gives people value even when they feel left out."],
      ["How can grades, sports, social media and friendships become false measures of identity?","Compare a fictional influencer's claims about worth with Genesis 1:26–28. Write a Scripture-based response.","Set one boundary on comparison and practice one stewardship habit.","Talk about pressures to perform; affirm gifts apart from achievements."],
      ["How does the image of God shape career ambitions, relationships and the treatment of people with different beliefs?","Use Genesis 1:26–28 to evaluate a fictional workplace decision that compromises dignity for success.","Define one purpose-driven decision for study, work or service.","Invite a conversation about vocation and dignity; respect the young adult's privacy."],
    ],
  },
  "2027-01-10": {
    coreTruth: "Trust in God leads to discerning obedience, never unquestioning compliance with unsafe demands.",
    applications: [
      ["What if a friend says you must hide something to prove loyalty?","Sort fictional requests into wise, questionable and unsafe; practice saying no and seeking adult help.","Identify two trusted adults you can approach if pressured.","Discuss how wise instructions differ from unsafe secrets."],
      ["How can we test a leader's advice against Scripture when friends disagree?","Read Genesis 6:22 and 9:12–17; develop a decision filter: biblical truth, safety, wise counsel.","Use the filter on a low-risk choice and reflect on the result.","Discuss a current decision without demanding private disclosure."],
      ["What is the difference between loyalty to God and loyalty to a powerful person or organization?","Evaluate a fictional work or ministry request using Scripture, conscience and accountability.","Write a personal integrity boundary and identify an appropriate accountability resource.","Invite a voluntary discussion about responsibility and healthy accountability."],
    ],
  },
  "2027-01-17": {
    coreTruth: "God can redeem suffering; forgiveness does not erase responsibility or require unsafe reconciliation.",
    applications: [
      ["If someone repeatedly hurts a classmate, what can forgiveness look like without allowing more harm?","Use imaginary conflict cards to distinguish apology, repair and getting help.","Practice a kind but firm boundary in a low-stakes situation.","Discuss boundaries using a fictional story, not personal incidents."],
      ["Why might forgiveness and restored trust require different decisions?","Read Genesis 50:15–21; map mercy, consequences, accountability and restored trust in a fictional friendship.","Write a private reflection on what healthy repair looks like; sharing is optional.","Discuss how a sincere apology differs from pressure to forgive immediately."],
      ["How can Christians pursue mercy and justice when a trusted person abuses authority?","Analyze Joseph's response alongside a fictional leadership conflict; distinguish forgiveness from access and trust.","Choose an appropriate route for raising an ethical concern in a hypothetical case.","Discuss how accountability can coexist with grace, without requiring disclosure."],
    ],
  },
  "2027-01-24": {
    coreTruth: "Faithful courage means trusting God and acting wisely, not chasing danger or proving toughness.",
    applications: [
      ["How could you respond when friends dare you to do something unsafe?","Practice a fictional pressure scenario: refuse, leave and ask for help.","Recall a past example of God's faithfulness and choose one safe brave action.","Ask what courage looks like when a friend pressures you."],
      ["How can fear of rejection affect our willingness to live out faith?","Compare David's motives in 1 Samuel 17:45–47 with a fictional social-pressure dilemma.","Prepare a respectful sentence to use when a group crosses your values.","Discuss one way to stand firm without escalating conflict."],
      ["When might faithfulness require risking reputation rather than physical safety?","Work through a fictional workplace integrity dilemma; compare options, consequences and wise counsel.","Identify one principled decision you can make with humility and support.","Talk about courage in work, study or leadership without demanding a particular choice."],
    ],
  },
  "2027-01-31": {
    coreTruth: "Prayer is a relationship with God sustained by consistency, not a performance or guarantee.",
    applications: [
      ["What gets in the way of talking to God during an ordinary school day?","Build a three-minute prayer routine using praise, thanks and requests.","Try the routine on five days and notice what helps.","Offer a quiet moment to pray together, without grading consistency."],
      ["What does Daniel's prayer rhythm teach us when schedules and distractions crowd out faith?","Design a realistic seven-day routine around study, activities and screen time; plan a reset if a day is missed.","Practice the routine and privately reflect on what changed.","Ask about helpful routines rather than monitoring private journal entries."],
      ["How can a prayer life remain sustainable through work, college, changing schedules and uncertainty?","Build a flexible rule of life with Scripture, prayer, rest and church community.","Practice one sustainable rhythm and evaluate it at week's end.","Invite reflection on spiritual rhythms and respect personal independence."],
    ],
  },
  "2027-02-07": {
    coreTruth: "Jesus seeks the lost with grace and calls us to repentance; welcoming others does not mean ignoring harm.",
    applications: [
      ["Who might feel invisible at school or church? What can welcoming them look like?","Design a friendly invitation for a fictional new classmate; practice respecting a no.","Invite someone into a group activity without pressuring them.","Ask how your teen can make a newcomer feel welcome."],
      ["Why did Jesus tell this parable to people criticizing Him for welcoming sinners?","Compare two fictional responses to a new student: judgment and gracious inclusion with clear boundaries.","Take one respectful step to include someone outside your usual circle.","Discuss grace and accountability in friendship."],
      ["How can a church welcome people who disagree or have difficult histories while maintaining safe boundaries?","Create a welcoming practice for a fictional ministry gathering, including how to respond to harm.","Offer a practical inclusion idea to an authorized ministry leader.","Discuss how hospitality can respect both dignity and boundaries."],
    ],
  },
  "2027-02-14": {
    coreTruth: "Grace changes our choices: repentance includes honest repair, not merely words.",
    applications: [
      ["What does it mean to make things right after taking or breaking something?","Write a fictional apology with three steps: admit, repair, change.","Practice taking responsibility for one ordinary mistake where appropriate.","Discuss a small way to repair harm without shaming anyone."],
      ["How might dishonest shortcuts, gossip or unfair advantage reveal a need for repentance?","Use Luke 19:8 to draw a repair plan for a fictional cheating or gossip situation.","Choose an honest habit to practice at school or online.","Talk about why responsibility matters more than appearances."],
      ["How should encountering Jesus change our financial, workplace and relational ethics?","Evaluate a fictional case involving an unfair gain; propose restitution and accountability.","Review one personal habit for integrity and choose a realistic improvement.","Invite a discussion about ethical decisions and personal responsibility."],
    ],
  },
  "2027-02-21": {
    coreTruth: "Love for our neighbor crosses social barriers and responds with compassion and wisdom.",
    applications: [
      ["How can we help someone being excluded without putting ourselves in danger?","Sort imaginary scenarios into direct kindness and getting adult support.","Make one safe act of kindness at school or church.","Talk through how to help and when to seek support."],
      ["What prejudice might keep people from helping someone outside their circle?","Map the Samaritan's actions to a fictional school or online exclusion scenario; identify safe ways to intervene.","Choose a respectful way to challenge exclusion or seek help.","Discuss a stereotype and how Scripture challenges it."],
      ["How can compassion become sustained service that respects the dignity of others?","Design a small service proposal for a local need, consulting authorized organizers and the people served.","Identify an existing church-approved service opportunity and inquire about participation.","Discuss community service that avoids assumptions and respects boundaries."],
    ],
  },
  "2027-02-28": {
    coreTruth: "Jesus has authority; trusting Him does not mean denying fear or facing hardship alone.",
    applications: [
      ["What did the disciples do when they were afraid? What can we do when we need support?","Create a fictional support map with prayer, a trusted adult and practical next steps.","Choose a short prayer and identify someone safe to speak to if worried.","Discuss how asking for help can be an act of wisdom."],
      ["Why can faithful people still experience fear, stress and unanswered prayer?","Read Mark 4:35–41; separate what the text promises from assumptions about every hardship.","Practice a healthy support habit and remember that reaching out is welcome.","Offer to listen without minimizing fear or demanding private details."],
      ["What does Jesus' authority mean when a crisis does not resolve quickly?","Compare simplistic answers with a compassionate, Scripture-grounded response to a fictional suffering friend.","Choose one practical way to offer appropriate support or seek it yourself.","Discuss how faith and appropriate professional or community support can coexist."],
    ],
  },
  "2027-03-07": {
    coreTruth: "Jesus' provision points to who He is; generosity is freely offered, not a transaction for rewards.",
    applications: [
      ["How can you share time or talents even if you have no money?","Plan a no-cost kindness project using available materials.","Give time or encouragement voluntarily this week.","Brainstorm a no-cost act of generosity together."],
      ["How is serving different from giving to get recognition or rewards?","Compare fictional service projects for motives, impact and consent; read John 6:35.","Carry out one voluntary act of service without seeking praise.","Discuss how generosity can be practiced without financial pressure."],
      ["What does responsible stewardship look like when study, work and budget demands compete?","Design a realistic voluntary service plan using time, skills and appropriate resources; no fundraising commitment.","Choose a sustainable contribution within your circumstances.","Talk about stewardship and generosity without requesting financial commitments."],
    ],
  },
  "2027-03-14": {
    coreTruth: "Jesus welcomes children; discipleship includes humble trust and protecting the dignity and safety of younger people.",
    applications: [
      ["Why did Jesus welcome the children when others tried to turn them away?","Create a welcome message for new participants; practice asking before touching or helping.","Welcome someone respectfully in a supervised group setting.","Discuss how children deserve to be heard and respected."],
      ["How can older teens influence a group without controlling younger participants?","Analyze a fictional group activity; identify inclusive leadership and appropriate adult supervision.","Model respectful language and include others during an approved group activity.","Discuss influence, consent and respect for personal boundaries."],
      ["What responsibilities come with growing into adulthood in a ministry that includes minors?","Review fictional leadership scenarios and distinguish participation from authorized volunteer responsibility; no private mentoring or unsupervised care.","Ask an authorized leader about formal training if interested in serving; do not assume a volunteer role.","Invite a discussion about adult responsibility and established safeguarding procedures."],
    ],
  },
  "2027-03-21": {
    coreTruth: "Jesus is a humble King whose kingdom challenges popularity, status and domination.",
    applications: [
      ["Why did Jesus enter on a donkey rather than showing off?","Compare two fictional team leaders: one demands attention, the other serves.","Choose one quiet act of helpfulness.","Ask how humble leadership differs from showing off."],
      ["How can followers of Jesus resist popularity-driven leadership?","Compare Matthew 21:1–11 with Zechariah 9:9; create a servant-leadership response to a fictional team conflict.","Lead by listening and giving credit to someone else.","Discuss influence that serves rather than controls."],
      ["How does Christ's kingship reshape ambition, authority and responsibility?","Evaluate a fictional workplace or ministry leadership decision against Zechariah 9:9 and Matthew 21.","Write one leadership principle to carry into work, study or ministry.","Discuss how ambition can coexist with humility and service."],
    ],
  },
  "2027-03-28": {
    coreTruth: "The resurrection is central to Christian hope and invites thoughtful witness, not pressure or dismissal of questions.",
    applications: [
      ["What did the women discover, and why is the news good?","Sequence the events in Matthew 28:1–10 and explain the story to a fictional friend.","Write a short sentence of Christian hope in your own words.","Invite a retelling of the Easter story and welcome questions."],
      ["Why does the resurrection matter beyond Easter celebrations?","Read Matthew 28:1–10; separate observations in the text from interpretation; practice a respectful response to a skeptical question.","Explain why the resurrection matters to you, without pressuring others.","Ask what questions Easter raises and listen without correcting immediately."],
      ["How does resurrection hope shape long-term decisions, grief, purpose and witness?","Discuss Matthew 28:1–10 and 1 Corinthians 15:12–20; distinguish Christian claims, reasons and honest uncertainties.","Write a personal statement of resurrection hope and one practical implication.","Invite an optional conversation about faith, questions and future plans."],
    ],
  },
};

export function buildTeenDifferentiation(date: string): TeenDifferentiation {
  const week = weekly[date];
  if (!week || week.applications.length !== TEEN_BANDS.length) {
    throw new Error("Missing teen curriculum applications for " + date);
  }
  return {
    coreTruth: week.coreTruth,
    facilitation: "Teach the shared passage together. Use the age-band prompts as parallel, optional responses within one supervised classroom, then gather for prayer. Older participants are learners, not automatically volunteers or supervisors. Use fictional examples; never require private disclosures. Follow existing ministry safeguarding and escalation procedures.",
    applications: TEEN_BANDS.map((ages, index) => {
      const [discussion, activity, weeklyChallenge, takeHome] = week.applications[index];
      return { ages, discussion, activity, weeklyChallenge, takeHome };
    }),
  };
}
