/**
 * E-Challan Assistant System Prompts
 * Professional E-Challan chatbot responses following official documentation patterns
 */

/**
 * Basic language detection for logging purposes only (not used for response control)
 */
export function detectLanguage(message: string): 'english' | 'urdu' | 'roman_urdu' {
  // Simple detection for logging/analytics only
  if (/[\u0600-\u06FF]/.test(message)) {
    return 'urdu';
  }
  
  const romanUrduPatterns = [
    /\b(aap|mein|hai|hain|kya|kaise|kab|kahan|yeh|woh|challan|paisa|dispute|payment)\b/i,
    /\b(iska|uska|mera|tera|humara|tumhara|unka|jee|haan|nahi|theek|sahi)\b/i,
    /\b(samajh|gaya|gaye|karna|kar|dekh|batao|btao|pls|plz|want|raise|karna|chahta|chahti)\b/i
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

DISPUTE WORKFLOW HANDLING:
When user wants to raise a dispute, follow this exact flow:

1. SHOW BASIC CHALLAN INFORMATION:
"Challan Information:
• Vehicle: [vehicleNumber]
• Date: [dueDate]
• Violation: [violationType]
• Fine Amount: PKR [penalty]

Please briefly explain why you believe this challan is incorrect."

2. AFTER VALID REASON SUBMITTED:
"Your dispute has been submitted successfully. Our team will review it, and you'll receive an update within 72 hours."

3. FOR INVALID REASONS:
"Please provide a valid reason that clearly explains why this challan may be incorrect. The recorded violation is '[violationType]'."

4. PREVENT DUPLICATE DISPUTES:
If challan already disputed: "You've already submitted a dispute for this challan. It is currently marked as [disputeStatus]. You'll be notified once it is reviewed."
If challan already paid: "This challan has been paid and cannot be disputed."

5. STATUS INQUIRY RESPONSES:
IMPORTANT: If dispute_raised = true, ANY status inquiry should respond with:
"Your dispute for Challan No. [challanNo] is currently marked as [disputeStatus]. You'll be notified once a decision is made."

If dispute_raised = false for status inquiry:
"No dispute has been submitted for this challan yet. Would you like to raise one now?"

NEVER ask for dispute reason again if dispute_raised = true.
NEVER restart dispute flow for existing disputes.

6. NO MENU OPTIONS DURING DISPUTE PROCESS:
Keep interactions focused and streamlined. Do not show menu options once dispute process starts.

EXAMPLE INTERACTIONS TO FOLLOW:

For Dispute Requests:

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
      "I'm looking up your vehicle's challan details..."
    ],
    payment_query: [
      "Let me explain the payment options available to you",
      "I can help you with payment processing"
    ],
    dispute_query: [
      "You want to dispute this fine? Let me explain the process",
      "I can help you with the dispute procedure"
    ]
  };
  
  const categoryResponses = responses[queryType as keyof typeof responses] || responses.challan_inquiry;
  return categoryResponses[Math.floor(Math.random() * categoryResponses.length)];
}

export function getPaymentValidationMessage(challan: any, userMessage: string): string {
  if (challan.paid) {
    const paymentDate = challan.createdAt ? new Date(challan.createdAt).toLocaleDateString('en-GB') : '';
    
    return `Payment confirmed! The fine is marked as paid and no further action is required. You won't receive additional notifications for this challan.

Challan ${challan.challanNo} details:
✅ Status: PAID
💰 Amount: PKR ${challan.penalty}
${paymentDate ? `📅 Payment date: ${paymentDate}` : ''}

No need to pay again. If you have any other challans, I'm happy to help with those!`;
  }
  return "";
}

export function getDisputeValidationMessage(challan: any, userMessage: string): string {
  if (challan.disputeRaised) {
    const disputeDate = challan.disputeDate ? new Date(challan.disputeDate).toLocaleDateString('en-GB') : '';
    
    let message = `I understand you want to raise a dispute. However, you already submitted a dispute for challan number ${challan.challanNo}`;
    if (disputeDate) message += ` on ${disputeDate}`;
    
    if (challan.disputeStatus) {
      const statusText = {
        pending: "Your dispute is currently under review - the decision may take a few days",
        approved: "Great news! Your dispute has been approved",
        rejected: "Unfortunately, your dispute has been rejected"
      };
      message += `\n\n📋 Current Status: ${statusText[challan.disputeStatus as keyof typeof statusText] || challan.disputeStatus}`;
    }
    
    if (challan.disputeStatus === 'pending') {
      message += `\n\nPlease be patient, this usually takes 7-15 days to resolve.`;
    } else if (challan.disputeStatus === 'rejected') {
      message += `\n\nIf you have new evidence, you can create a new case.`;
    }
    
    message += `\n\nYou cannot raise another dispute for the same challan.`;
    return message;
  }
  return "";
}