import React from 'react';
import { cn } from '@/lib/utils';

interface ChatBubbleProps {
  message: string;
  isUser: boolean;
  timestamp?: Date;
  className?: string;
}

const ChatBubble: React.FC<ChatBubbleProps> = ({
  message,
  isUser,
  timestamp,
  className,
}) => {
  return (
    <div className={cn('flex flex-col', isUser ? 'items-end' : 'items-start')}>
      <div
        className={cn(
          isUser ? 'chat-bubble-user' : 'chat-bubble-assistant',
          'max-w-xs sm:max-w-sm break-words',
          className
        )}
      >
        <p className="text-sm leading-relaxed">{message}</p>
      </div>
      {timestamp && (
        <span className="text-xs text-slate-500 mt-1 px-2">
          {timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      )}
    </div>
  );
};

export default ChatBubble;