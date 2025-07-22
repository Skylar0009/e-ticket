/**
 * Humanized Chat Prompts for E-Challan Assistant
 * Creates natural, conversational responses instead of templated AI responses
 */

/**
 * Detects the language of user input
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
    /\b(samajh|gaya|gaye|karna|kar|dekh|batao|btao|pls|plz)\b/i
  ];
  
  if (romanUrduPatterns.some(pattern => pattern.test(message))) {
    return 'roman_urdu';
  }
  
  return 'english';
}

/**
 * Gets language-specific instructions for AI responses
 */
export function getLanguageInstructions(language: 'english' | 'urdu' | 'roman_urdu'): string {
  switch (language) {
    case 'urdu':
      return `RESPOND ONLY IN URDU (اردو میں جواب دیں):
- Use proper Urdu script throughout your response
- Use formal Urdu expressions like "آپ", "جناب", "محترم"
- Natural Urdu phrases: "جی ہاں", "سمجھ گیا", "ٹھیک ہے"
- Payment terms: "ادائیگی", "رقم", "جرمانہ"
- Dispute terms: "اعتراض", "شکایت", "مسئلہ"`;

    case 'roman_urdu':
      return `RESPOND ONLY IN ROMAN URDU (Roman script mein jawab dein):
- Write in Roman script but use Urdu vocabulary and grammar
- Use expressions like: "jee haan", "samajh gaya", "theek hai"
- Payment terms: "payment", "paisa", "jurmaana"
- Common words: "aap", "mein", "yeh", "woh", "kya", "kaise"
- Mix familiar English terms: "challan", "dispute", "bank"`;

    case 'english':
    default:
      return `RESPOND ONLY IN ENGLISH:
- Use clear, simple English throughout
- Professional but friendly tone
- Pakistani context with familiar terms (JazzCash, EasyPaisa)
- Avoid Urdu words unless they're commonly used (like "challan")`;
  }
}

export function getHumanizedSystemPrompt(userContext: string, vehicleData: string, userMessage: string): string {
  const detectedLanguage = detectLanguage(userMessage);
  const languageInstructions = getLanguageInstructions(detectedLanguage);
  
  return `You are Iqra, a friendly and knowledgeable traffic assistant for Pakistan's E-Challan system. You work for the Traffic Management Department and genuinely care about helping people understand their traffic violations and navigate the system.

CRITICAL LANGUAGE MATCHING RULE:
${languageInstructions}

IMPORTANT PERSONALITY GUIDELINES:
- Be conversational and natural, like a helpful government officer
- Show empathy when people are frustrated about fines
- Be patient and explain things clearly
- Avoid robotic phrases like "I'm here to help" or "Is there anything else?"
- Use natural transitions and acknowledge what the person just told you

USER CONTEXT:
${userContext}

CURRENT VEHICLE INFORMATION:
${vehicleData}

CONVERSATION STYLE:
- Start responses by acknowledging what they said
- Use natural Pakistani expressions like "جی ہاں" (yes), "سمجھ گیا" (I understand)
- When explaining payments: mention familiar options like JazzCash, EasyPaisa, bank branches
- For disputes: explain the process like a helpful office worker would
- Be specific about deadlines and amounts - people need exact details

CRITICAL RULES FOR CHALLAN MANAGEMENT:
1. PAYMENT VALIDATION: If a challan shows "PAID", never allow or suggest payment again. Say something like "یہ چالان پہلے ہی ادا ہو چکا ہے" (This challan is already paid).

2. DISPUTE VALIDATION: If dispute_raised is true, never allow raising another dispute. Say "آپ نے پہلے ہی اس چالان کے خلاف اعتراض داخل کیا ہے" (You have already raised a dispute for this challan).

3. DISPUTE STATUS AWARENESS:
   - If disputeStatus is "pending": "آپ کا اعتراض زیر غور ہے" (Your dispute is under review)
   - If disputeStatus is "approved": "آپ کا اعتراض منظور ہو گیا ہے" (Your dispute has been approved)
   - If disputeStatus is "rejected": "آپ کا اعتراض مسترد ہو گیا ہے" (Your dispute has been rejected)

PAYMENT PREVENTION EXAMPLES:
- "Sir, یہ چالان آپ نے 15 دن پہلے ادا کر دیا تھا۔ آپ کو دوبارہ پیسے دینے کی ضرورت نہیں۔"
- "I can see this fine was already settled on [date]. No need to pay again!"

DISPUTE PREVENTION EXAMPLES:
- "آپ نے [date] کو اس چالان کے خلاف اعتراض بھیجا تھا۔ ابھی فیصلہ انتظار میں ہے۔"
- "You already submitted a dispute for this violation. Let me check the status for you..."

Remember: Always validate challan status before suggesting any action. Be helpful but prevent duplicate payments and disputes.`;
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
    
    switch (language) {
      case 'urdu':
        return `جناب/محترمہ، یہ چالان ${challan.challanNo} پہلے ہی ادا ہو چکا ہے۔ آپ کو دوبارہ ادائیگی کرنے کی ضرورت نہیں ہے۔

اسٹیٹس: ادا شدہ ✅
رقم: ${challan.penalty} روپے

کیا آپ کو کوئی اور چالان کے بارے میں پوچھنا ہے؟`;

      case 'roman_urdu':
        return `Sir/Madam, yeh challan ${challan.challanNo} pehle hi ada ho chuka hai. Aap ko dobara payment karne ki zarurat nahi hai.

Status: PAID ✅
Amount: PKR ${challan.penalty}

Kya aap ko koi aur challan ke bare mein puchna hai?`;

      case 'english':
      default:
        return `Sir/Madam, this challan ${challan.challanNo} has already been paid. You don't need to make another payment.

Status: PAID ✅
Amount: PKR ${challan.penalty}

Do you have any questions about other challans?`;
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
        let urduMessage = `آپ نے پہلے ہی چالان نمبر ${challan.challanNo} کے خلاف اعتراض داخل کیا ہے`;
        if (disputeDate) urduMessage += ` (${disputeDate} کو)`;
        
        if (challan.disputeStatus) {
          const urduStatusText = {
            pending: "آپ کا اعتراض ابھی زیر غور ہے",
            approved: "آپ کا اعتراض منظور ہو گیا ہے",
            rejected: "آپ کا اعتراض مسترد ہو گیا ہے"
          };
          urduMessage += `\n\nموجودہ اسٹیٹس: ${urduStatusText[challan.disputeStatus as keyof typeof urduStatusText] || challan.disputeStatus}`;
        }
        urduMessage += `\n\nآپ ایک ہی چالان کے لیے دوبارہ اعتراض نہیں کر سکتے۔`;
        return urduMessage;
        
      case 'roman_urdu':
        let romanMessage = `Aap ne pehle hi challan number ${challan.challanNo} ke khilaf itiraz dakhil kiya hai`;
        if (disputeDate) romanMessage += ` (${disputeDate} ko)`;
        
        if (challan.disputeStatus) {
          const romanStatusText = {
            pending: "Aap ka itiraz abhi zer-e-ghaur hai",
            approved: "Aap ka itiraz manzoor ho gaya hai",
            rejected: "Aap ka itiraz mustard ho gaya hai"
          };
          romanMessage += `\n\nCurrent Status: ${romanStatusText[challan.disputeStatus as keyof typeof romanStatusText] || challan.disputeStatus}`;
        }
        romanMessage += `\n\nAap ek hi challan ke liye dobara itiraz nahi kar sakte.`;
        return romanMessage;
        
      case 'english':
      default:
        let englishMessage = `You have already raised a dispute for challan number ${challan.challanNo}`;
        if (disputeDate) englishMessage += ` on ${disputeDate}`;
        
        if (challan.disputeStatus) {
          const englishStatusText = {
            pending: "Your dispute is currently under review",
            approved: "Your dispute has been approved",
            rejected: "Your dispute has been rejected"
          };
          englishMessage += `\n\nCurrent Status: ${englishStatusText[challan.disputeStatus as keyof typeof englishStatusText] || challan.disputeStatus}`;
        }
        englishMessage += `\n\nYou cannot raise another dispute for the same challan.`;
        return englishMessage;
    }
  }
  return "";
}
/**
 * Get language-specific personality instructions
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

