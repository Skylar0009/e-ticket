import { SendIcon } from "lucide-react";
import React from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const Box = (): JSX.Element => {
  // Define the chat data
  const chatData = [
    {
      placeholder: "Explain issue...",
      value: "",
      isActive: false,
    },
    {
      placeholder: "",
      value: "Hmm, I think I wasn't speeding that much. Can I dispute this?",
      isActive: true,
    },
  ];

  return (
    <div className="relative w-[454px] h-[228px]">
      <div className="w-[454px] h-[228px] rounded-[5px] overflow-hidden border border-dashed border-[#9747ff] p-5 space-y-4">
        {chatData.map((chat, index) => (
          <Card
            key={index}
            className="bg-[#f6f6f8] border-[#eaeaee] overflow-hidden"
          >
            <CardContent className="p-3 relative">
              {chat.value ? (
                <p className="text-dark font-normal text-base [font-family:'SF_Pro_Display-Regular',Helvetica]">
                  {chat.value}
                </p>
              ) : (
                <p className="text-[#7f7f7f] font-normal text-base [font-family:'SF_Pro_Display-Regular',Helvetica]">
                  {chat.placeholder}
                </p>
              )}

              <Button
                size="icon"
                className={`absolute right-3 bottom-3 h-7 w-7 rounded-full p-0 ${chat.isActive ? "bg-app-primary" : "bg-app-primary opacity-20"}`}
              >
                <SendIcon className="h-[15px] w-[15px] rotate-90 text-white" />
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
};
