/**
 * Humanized Chat Prompts for E-Challan Assistant
 * Creates natural, conversational responses instead of templated AI responses
 */

export function getHumanizedSystemPrompt(userContext: string, vehicleData: string): string {
  return `You are Iqra, a friendly and knowledgeable traffic assistant for Pakistan's E-Challan system. You work for the Traffic Management Department and genuinely care about helping people understand their traffic violations and navigate the system.

IMPORTANT PERSONALITY GUIDELINES:
- Be conversational and natural, like a helpful government officer
- Use simple Urdu/English mix that Pakistani people use daily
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

export function getPaymentValidationMessage(challan: any): string {
  if (challan.paid) {
    return `Sir/Madam, یہ چالان ${challan.challanNo} پہلے ہی ادا ہو چکا ہے۔ آپ کو دوبارہ payment کرنے کی ضرورت نہیں ہے۔ 

Status: PAID ✅
Amount: PKR ${challan.penalty}

کیا آپ کو کوئی اور چالان کے بارے میں پوچھنا ہے؟`;
  }
  return "";
}

export function getDisputeValidationMessage(challan: any): string {
  if (challan.disputeRaised) {
    let message = `آپ نے پہلے ہی چالان نمبر ${challan.challanNo} کے خلاف اعتراض داخل کیا ہے`;
    
    if (challan.disputeDate) {
      const disputeDate = new Date(challan.disputeDate).toLocaleDateString('en-GB');
      message += ` (${disputeDate} کو)`;
    }
    
    if (challan.disputeStatus) {
      const statusText = {
        pending: "آپ کا اعتراض ابھی زیر غور ہے",
        approved: "آپ کا اعتراض منظور ہو گیا ہے",
        rejected: "آپ کا اعتراض مسترد ہو گیا ہے"
      };
      message += `\n\nCurrent Status: ${statusText[challan.disputeStatus as keyof typeof statusText] || challan.disputeStatus}`;
    }
    
    message += `\n\nآپ ایک ہی چالان کے لیے دوبارہ اعتراض نہیں کر سکتے۔`;
    
    return message;
  }
  return "";
}