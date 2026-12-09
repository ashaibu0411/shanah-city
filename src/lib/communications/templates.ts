export type CommunicationTemplateSeed = {
  key: string;
  title: string;
  subject: string;
  body: string;
  purpose: string;
};

export const COMMUNICATION_TEMPLATES: CommunicationTemplateSeed[] = [
  { key: "sunday", title: "Sunday Celebration Service", subject: "Sunday Celebration", body: "Join us this Sunday for our Celebration Service. We would love to worship with you.", purpose: "service_reminder" },
  { key: "friday", title: "Friday Glory Encounter Service", subject: "Friday Glory Encounter", body: "Join us this Friday for Glory Encounter. Come expecting God to meet you.", purpose: "service_reminder" },
  { key: "announcement", title: "Church announcements", subject: "Church announcement", body: "Here is a short update from Shanah City.", purpose: "announcement" },
  { key: "event", title: "Upcoming events", subject: "Upcoming event", body: "You are invited to an upcoming Shanah City gathering.", purpose: "event_reminder" },
  { key: "ministry", title: "Ministry meetings", subject: "Ministry meeting", body: "This is a reminder for an upcoming ministry meeting.", purpose: "ministry_update" },
  { key: "visitor", title: "Visitor follow-up", subject: "Good to meet you", body: "Thank you for worshiping with us. We would be glad to welcome you again.", purpose: "visitor_followup" },
  { key: "kids_pickup", title: "Children's ministry pickup notifications", subject: "Kids Ministry", body: "Please contact the Kids Ministry desk regarding your child. This note does not include a child's name, health details, or pickup code, and it does not replace an emergency call.", purpose: "kids_contact" },
  { key: "admin_update", title: "Important administrative updates", subject: "Administrative update", body: "Shanah City has an administrative update for you.", purpose: "announcement" },
];
