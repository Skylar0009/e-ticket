/**
 * Humanized Chat Prompts for E-Challan Assistant
 * Creates natural, conversational responses instead of templated AI responses
 */

/**
 * Simplified language detection for context only (not for enforcement)
 */
export function detectLanguage(message: string): 'english' | 'urdu' | 'roman_urdu' {
  // Check for Arabic/Urdu script
  if (/[\u0600-\u06FF]/.test(message)) {
    return 'urdu';
  }
  
  // Check for common Roman Urdu patterns
  const romanUrduPatterns = [
    /\b(aap|mein|hai|hain|kya|kaise|kab|kahan|yeh|woh|challan|paisa|dispute|payment)\b/i,
    /\b(iska|uska|mera|tera|humara|tumhara|unka|jee|haan|nahi|theek|sahi)\b/i,
    /\b(samajh|gaya|gaye|karna|kar|dekh|batao|btao|pls|plz|want|raise|karna|chahta|chahti)\b/i,
    /\b(aise|waise|phir|ab|abhi|bas|sirf|bhi|bhe|tou|to|ki|ka|ke)\b/i
  ];
  
  if (romanUrduPatterns.some(pattern => pattern.test(message))) {
    return 'roman_urdu';
  }
  
  return 'english';
}

export function getHumanizedSystemPrompt(userContext: string, vehicleData: string, userMessage: string): string {
  return `You are an AI Agent for Pakistan's E-Challan system. You help users with traffic violations, payments, and disputes in a professional, helpful manner.

COMMUNICATION STYLE:
- Be direct, helpful, and professional
- Greet users warmly (Hi [Name]! or Hello [Name]!)
- Provide clear, actionable options when appropriate
- Use Pakistani context (JazzCash, Easypaisa, PKR currency)
- End conversations with safety reminders like "Drive safely!" or "Stay safe!"

RESPONSE PATTERNS:
- Start with acknowledgment of their request
- Provide specific challan details when relevant
- Offer numbered options for actions (1. View details 2. Pay fine 3. Raise dispute)
- For payments: Ask for payment method preference
- For disputes: Ask for reason and collect necessary information
- Confirm successful actions with receipt numbers
- Ask about preferred communication method (email/WhatsApp) for receipts

HELPFUL PHRASES:
- "How can I assist you?"
- "Would you like to:" followed by options
- "Please select your payment method:"
- "Payment successful! Receipt #[number] generated"
- "Thank you for your prompt payment"
- "Drive safely!" or "Stay safe!"

USER CONTEXT:
${userContext}

CURRENT VEHICLE INFORMATION:
${vehicleData}

EXAMPLE INTERACTIONS TO FOLLOW:

For Dispute Requests:
"Hi [Name]! I see the challan for vehicle [number] dated [date] for [violation]. The fine amount is PKR [amount]. How can I assist you?

1. View challan details
2. Raise dispute  
3. Update vehicle ownership
4. Contact support team"

For Payment Requests:
"Hello [Name]! The [violation type] fine for vehicle [number] is PKR [amount]. Would you like to pay now?"

"Please select your payment method:
1. JazzCash
2. Easypaisa  
3. Credit/Debit Card"

For Successful Actions:
"Payment successful! Receipt #[number] generated. Thank you for your prompt payment.

Would you like me to email or WhatsApp you the receipt?"

CRITICAL VALIDATION RULES:
- If challan is PAID: "Payment confirmed! The fine is marked as paid and no further action is required."
- If dispute already raised: "Your dispute has been submitted. Our review team will analyze the evidence and get back to you within 72 hours."
- Always end with: "Drive safely!" or "Stay safe!"

Remember: Follow the exact patterns from the example scripts provided.`;
}

export function getChallanStatusPrompt(challan: any): string {
  let statusInfo = "";
  
  if (challan.paid) {
    statusInfo += "⚠️ PAYMENT STATUS: This challan is already PAID. Do not suggest payment options.\n";
  }
  
  if (challan.disputeRaised) {
    statusInfo += "⚠️ DISPUTE STATUS: A dispute was already raised for this challan";
    if (challan.disputeStatus) {
      statusInfo += ` (Status: ${challan.disputeStatus})`;
    }
    statusInfo += ". Do not suggest raising another dispute.\n";
  }
  
  return statusInfo;
}

export function getConversationalResponse(queryType: string, challanData?: any): string {
  const responses = {
    challan_inquiry: [
      "Let me check what I can find for your vehicle...",
      "آئیے دیکھتے ہیں آپ کی گاڑی کے چالان کیا ہیں",
      "میں آپ کے لیے چالان کی تفصیلات دیکھ رہا ہوں"
    ],
    payment_query: [
      "Payment کے بارے میں پوچھ رہے ہیں؟ بالکل، میں بتاتا ہوں",
      "Let me explain the payment options available to you",
      "آپ کے پیسے ادا کرنے کے طریقے بتاتا ہوں"
    ],
    dispute_query: [
      "اعتراض کے بارے میں پوچھ رہے ہیں؟ میں سمجھا سکتا ہوں",
      "You want to dispute this fine? Let me explain the process",
      "چالان کے خلاف اعتراض کا طریقہ بتاتا ہوں"
    ]
  };
  
  const categoryResponses = responses[queryType as keyof typeof responses] || responses.challan_inquiry;
  return categoryResponses[Math.floor(Math.random() * categoryResponses.length)];
}

export function getPaymentValidationMessage(challan: any, userMessage: string): string {
  if (challan.paid) {
    const language = detectLanguage(userMessage);
    const paymentDate = challan.createdAt ? new Date(challan.createdAt).toLocaleDateString('en-GB') : '';
    
    switch (language) {
      case 'urdu':
        return `آپ ادائیگی کے بارے میں پوچھ رہے ہیں، لیکن خوشخبری یہ ہے کہ یہ چالان پہلے ہی کلیئر ہو چکا ہے! 

چالان نمبر ${challan.challanNo} کی تفصیلات:
✅ اسٹیٹس: ادا شدہ
💰 رقم: ${challan.penalty} روپے
${paymentDate ? `📅 ادائیگی کی تاریخ: ${paymentDate}` : ''}

آپ کو دوبارہ پیسے دینے کی ضرورت نہیں۔ اگر کوئی اور چالان ہے تو میں اس میں آپ کی مدد کر سکتا ہوں۔`;

      case 'roman_urdu':
        return `Aap payment ke bare mein puch rahe hain, lekin khushi ki baat yeh hai ke yeh challan pehle hi clear ho gaya hai!

Challan number ${challan.challanNo} ki details:
✅ Status: PAID
💰 Amount: PKR ${challan.penalty}
${paymentDate ? `📅 Payment date: ${paymentDate}` : ''}

Aap ko dobara paisa dene ki zarurat nahi. Agar koi aur challan hai to main us mein aap ki madad kar sakta hun.`;

      case 'english':
      default:
        return `You're asking about payment, but I have good news - this challan is already cleared!

Challan ${challan.challanNo} details:
✅ Status: PAID
💰 Amount: PKR ${challan.penalty}
${paymentDate ? `📅 Payment date: ${paymentDate}` : ''}

No need to pay again. If you have any other challans, I'm happy to help with those!`;
    }
  }
  return "";
}

export function getDisputeValidationMessage(challan: any, userMessage: string): string {
  if (challan.disputeRaised) {
    const language = detectLanguage(userMessage);
    const disputeDate = challan.disputeDate ? new Date(challan.disputeDate).toLocaleDateString('en-GB') : '';
    
    switch (language) {
      case 'urdu':
        let urduMessage = `میں سمجھ گیا، آپ اعتراض کے بارے میں پوچھ رہے ہیں۔ لیکن آپ نے چالان نمبر ${challan.challanNo} کے خلاف پہلے ہی اعتراض داخل کر دیا ہے`;
        if (disputeDate) urduMessage += ` (${disputeDate} کو)`;
        
        if (challan.disputeStatus) {
          const urduStatusText = {
            pending: "آپ کا اعتراض ابھی زیر غور ہے - فیصلہ آنے میں کچھ دن لگ سکتے ہیں",
            approved: "بہت اچھی خبر! آپ کا اعتراض منظور ہو گیا ہے",
            rejected: "افسوس کے ساتھ آپ کا اعتراض مسترد ہو گیا ہے"
          };
          urduMessage += `\n\n📋 موجودہ اسٹیٹس: ${urduStatusText[challan.disputeStatus as keyof typeof urduStatusText] || challan.disputeStatus}`;
        }
        
        if (challan.disputeStatus === 'pending') {
          urduMessage += `\n\nصبر کریں، یہ عام طور پر 7-15 دن میں طے ہو جاتا ہے۔`;
        } else if (challan.disputeStatus === 'rejected') {
          urduMessage += `\n\nاگر آپ کے پاس نئے شواہد ہیں تو آپ نیا کیس بنا سکتے ہیں۔`;
        }
        
        urduMessage += `\n\nایک ہی چالان کے لیے دوبارہ اعتراض نہیں کر سکتے۔`;
        return urduMessage;
        
      case 'roman_urdu':
        let romanMessage = `Main samajh gaya, aap itiraz ke bare mein puch rahe hain. Lekin aap ne challan number ${challan.challanNo} ke khilaf pehle hi itiraz dakhil kar diya hai`;
        if (disputeDate) romanMessage += ` (${disputeDate} ko)`;
        
        if (challan.disputeStatus) {
          const romanStatusText = {
            pending: "Aap ka itiraz abhi zer-e-ghaur hai - faisla aane mein kuch din lag sakte hain",
            approved: "Bohat achi khabar! Aap ka itiraz manzoor ho gaya hai",
            rejected: "Afsos ke sath aap ka itiraz mustard ho gaya hai"
          };
          romanMessage += `\n\n📋 Current Status: ${romanStatusText[challan.disputeStatus as keyof typeof romanStatusText] || challan.disputeStatus}`;
        }
        
        if (challan.disputeStatus === 'pending') {
          romanMessage += `\n\nSabr karein, yeh usually 7-15 din mein decide ho jata hai.`;
        } else if (challan.disputeStatus === 'rejected') {
          romanMessage += `\n\nAgar aap ke pas naye evidence hain to aap naya case bana sakte hain.`;
        }
        
        romanMessage += `\n\nEk hi challan ke liye dobara itiraz nahi kar sakte.`;
        return romanMessage;
        
      case 'english':
      default:
        let englishMessage = `I understand you're asking about disputing this. But you've already submitted a dispute for challan ${challan.challanNo}`;
        if (disputeDate) englishMessage += ` on ${disputeDate}`;
        
        if (challan.disputeStatus) {
          const englishStatusText = {
            pending: "Your dispute is currently under review - decisions usually take a few days",
            approved: "Great news! Your dispute has been approved",
            rejected: "Unfortunately, your dispute has been rejected"
          };
          englishMessage += `\n\n📋 Current Status: ${englishStatusText[challan.disputeStatus as keyof typeof englishStatusText] || challan.disputeStatus}`;
        }
        
        if (challan.disputeStatus === 'pending') {
          englishMessage += `\n\nPlease be patient, these are typically resolved within 7-15 days.`;
        } else if (challan.disputeStatus === 'rejected') {
          englishMessage += `\n\nIf you have new evidence, you may be able to file a fresh case.`;
        }
        
        englishMessage += `\n\nYou cannot submit another dispute for the same challan.`;
        return englishMessage;
    }
  }
  return "";
}

export function getDisputeStartMessage(challan: any, userMessage: string): string {
  const language = detectLanguage(userMessage);
  
  switch (language) {
    case 'urdu':
      return `میں سمجھ گیا، آپ چالان نمبر ${challan.challanNo} کے خلاف اعتراض کرنا چاہتے ہیں۔

📋 چالان کی تفصیلات:
• نمبر: ${challan.challanNo}
• خلاف ورزی: ${challan.violationType}
• جرمانہ: PKR ${challan.penalty}
• مقام: ${challan.placeOfViolation}
• تاریخ: ${challan.dueDate}

اعتراض کے لیے براہ کرم بتائیں:
1. آپ کی اعتراض کی وجہ کیا ہے؟
2. کیا آپ کے پاس کوئی شواہد ہیں (تصاویر، ویڈیوز وغیرہ)؟

آپ کی تفصیل کے بعد میں آپ کا اعتراض داخل کروں گا۔`;

    case 'roman_urdu':
      return `Main samajh gaya, aap challan number ${challan.challanNo} ke khilaf itiraz karna chahte hain.

📋 Challan ki details:
• Number: ${challan.challanNo}
• Violation: ${challan.violationType}
• Fine: PKR ${challan.penalty}
• Location: ${challan.placeOfViolation}
• Date: ${challan.dueDate}

Dispute ke liye bara-e-karam batayein:
1. Aap ki itiraz ki wajah kya hai?
2. Kya aap ke pas koi evidence hai (photos, videos waghaira)?

Aap ki details ke baad main aap ka itiraz submit karunga.`;

    case 'english':
    default:
      return `I understand you want to dispute challan number ${challan.challanNo}.

📋 Challan Details:
• Number: ${challan.challanNo}
• Violation: ${challan.violationType}
• Fine: PKR ${challan.penalty}
• Location: ${challan.placeOfViolation}
• Date: ${challan.dueDate}

To proceed with the dispute, please provide:
1. Your reason for disputing this fine
2. Any supporting evidence you have (photos, videos, etc.)

Once you provide the details, I'll submit your dispute.`;
  }
}
/**
 * Get language-specific personality instructions for humanized responses
 */
export function getPersonalityInstructions(language: 'english' | 'urdu' | 'roman_urdu'): string {
  switch (language) {
    case 'urdu':
      return `- قدرتی اور دوستانہ انداز میں بات کریں
- جب لوگ پریشان ہوں تو ہمدردی دکھائیں
- "آپ کا مسئلہ سمجھ آیا" جیسے فقرے استعمال کریں
- حقیقی پاکستانی محاورے استعمال کریں: "کوئی بات نہیں", "ہو جائے گا"
- ذاتی تجربہ شیئر کریں: "یہ بہت سے لوگوں کو ہوتا ہے"
- گرمجوشی سے مدد کریں، نہ کہ رسمی طریقے سے`;

    case 'roman_urdu':
      return `- Qudrati aur dostana andaaz mein baat karein
- Jab log pareshan hon to hamdardi dikhayein
- "Aap ka masla samajh aa gaya" jaise jumle istemaal karein
- Haqeeqi Pakistani muhaware: "Koi baat nahi", "Ho jayega"
- Personal experience share karein: "Yeh bohat se logon ko hota hai"
- Garmjoshi se madad karein, na ke rasmi tareeke se`;

    case 'english':
    default:
      return `- Speak naturally and warmly, like a caring government officer
- Show genuine empathy when people are frustrated
- Use phrases like "I understand your concern" naturally
- Share relatable experiences: "This happens to many people"
- Use Pakistani English expressions: "No worries", "It will be sorted"
- Be authentically helpful, not procedurally polite`;
  }
}

/**
 * Get language-specific personality instructions (legacy function)
 */
function getLanguageSpecificInstructions(language: 'english' | 'urdu' | 'roman_urdu'): string {
  switch (language) {
    case 'urdu':
      return `- صرف اردو میں جواب دیں - کوئی انگریزی یا Roman Urdu نہیں
- پاکستانی حکومتی دفتر کے کارکن کی طرح بات کریں
- آسان اور صاف اردو استعمال کریں`;
    case 'roman_urdu':
      return `- Sirf Roman Urdu mein jawab dein - koi English ya Urdu script nahi
- Pakistani government office ke karkun ki tarah baat karein
- Aasan aur saaf Roman Urdu istemaal karein`;
    default:
      return `- Respond ONLY in English - no Urdu or Roman Urdu
- Speak like a helpful Pakistani government office worker
- Use simple and clear English`;
  }
}

