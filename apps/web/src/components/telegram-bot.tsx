import { useEffect, useRef, useState } from "react";

import {
  Button,
  ChatMessage,
  ChatMessages,
  FieldAction,
  Modal,
  Spinner,
  Stack,
  SupportingText,
  Textarea,
  TextLink,
} from "@interviews-tracker/design-system";

import { useLocalStorage } from "../hooks/use-local-storage";
import { api } from "../lib/api";

interface Message {
  role: "user" | "bot";
  text: string;
  timestamp: Date;
}

interface TelegramResponse {
  success: boolean;
  intent?: {
    type: string;
    confidence: number;
    reasoning: string;
  };
  messages: Array<{
    role: "user" | "bot";
    text: string;
    timestamp: string;
  }>;
  data?: unknown;
  error?: string;
}

const STORAGE_KEY = "telegram-bot-messages";

function loadMessages(): Message[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    return parsed.map((msg: { role: string; text: string; timestamp: string }) => ({
      ...msg,
      timestamp: new Date(msg.timestamp),
    }));
  } catch {
    return [];
  }
}

function saveMessages(messages: Message[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
  } catch {
    // Ignore storage errors
  }
}

function formatMarkdown(text: string): JSX.Element {
  // Enhanced markdown parser for **bold**, [text](url), and plain URLs
  const parts: (string | JSX.Element)[] = [];
  let remaining = text;
  let key = 0;

  while (remaining.length > 0) {
    // Try to match **bold**
    const boldMatch = remaining.match(/\*\*(.+?)\*\*/);
    if (boldMatch && boldMatch.index !== undefined) {
      // Add text before match
      if (boldMatch.index > 0) {
        parts.push(remaining.substring(0, boldMatch.index));
      }
      // Add bold text
      parts.push(<strong key={`bold-${key++}`}>{boldMatch[1]}</strong>);
      remaining = remaining.substring(boldMatch.index + boldMatch[0].length);
      continue;
    }

    // Try to match [text](url) - markdown links
    const markdownLinkMatch = remaining.match(/\[([^\]]+)\]\(([^)]+)\)/);
    if (markdownLinkMatch && markdownLinkMatch.index !== undefined) {
      // Add text before match
      if (markdownLinkMatch.index > 0) {
        parts.push(remaining.substring(0, markdownLinkMatch.index));
      }
      // Add link
      parts.push(
        <TextLink key={`link-${key++}`} href={markdownLinkMatch[2]} target="_blank" rel="noopener noreferrer">
          {markdownLinkMatch[1]}
        </TextLink>
      );
      remaining = remaining.substring(markdownLinkMatch.index + markdownLinkMatch[0].length);
      continue;
    }

    // Try to match plain URLs (http://, https://)
    const urlMatch = remaining.match(/(https?:\/\/[^\s)]+)/);
    if (urlMatch && urlMatch.index !== undefined) {
      // Add text before match
      if (urlMatch.index > 0) {
        parts.push(remaining.substring(0, urlMatch.index));
      }
      // Add plain URL as clickable link
      const url = urlMatch[1];
      // Shorten display text for long URLs
      const displayText = url.length > 50 ? `${url.substring(0, 47)}...` : url;
      parts.push(
        <TextLink key={`url-${key++}`} href={url} target="_blank" rel="noopener noreferrer" title={url}>
          {displayText}
        </TextLink>
      );
      remaining = remaining.substring(urlMatch.index + urlMatch[0].length);
      continue;
    }

    // No more matches, add remaining text
    parts.push(remaining);
    break;
  }

  return <>{parts}</>;
}

export function TelegramBot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>(() => loadMessages());
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const isDraggingRef = useRef(false);
  const _dragStartRef = useRef({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  // Store button position in localStorage
  const [position, setPosition] = useLocalStorage<{ x: number; y: number }>("chatbot-position", { x: 24, y: 24 });

  const handleClose = () => {
    setIsOpen(false);
  };

  // Save messages to localStorage whenever they change
  useEffect(() => {
    saveMessages(messages);
  }, [messages]);

  useEffect(() => {
    if (isOpen) messagesEndRef.current?.scrollIntoView({ block: "nearest" });
  }, [isOpen, isLoading, messages]);

  const handleSendMessage = async () => {
    if (!inputValue.trim() || isLoading) return;

    const userMessage = inputValue.trim();
    setInputValue("");

    // Optimistically show user message immediately
    const userMsg: Message = {
      role: "user",
      text: userMessage,
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const response = await api.telegramQuery(userMessage);

      // Add only the bot responses (user message already shown)
      const botMessages: Message[] = response.messages
        .filter((msg) => msg.role === "bot")
        .map((msg) => ({
          role: msg.role,
          text: msg.text,
          timestamp: new Date(msg.timestamp),
        }));

      setMessages((prev) => [...prev, ...botMessages]);
    } catch (error) {
      // Add error message
      setMessages((prev) => [
        ...prev,
        {
          role: "bot",
          text: `❌ Error: ${error instanceof Error ? error.message : "Failed to send message"}`,
          timestamp: new Date(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSendMessage();
    }
  };

  const handleClear = () => {
    setMessages([]);
  };

  // Drag functionality
  const handleMouseDown = (e: React.MouseEvent<HTMLButtonElement>) => {
    const startX = e.clientX;
    const startY = e.clientY;
    const startPosX = position.x;
    const startPosY = position.y;
    let hasMoved = false;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = startX - moveEvent.clientX; // Inverted: moving right = decreasing x
      const deltaY = startY - moveEvent.clientY; // Inverted: moving down = decreasing y

      // Only start dragging if moved more than 3px (to distinguish from clicks)
      if (!hasMoved && (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3)) {
        hasMoved = true;
        isDraggingRef.current = true;
        setIsDragging(true);
      }

      if (hasMoved && buttonRef.current) {
        const rect = buttonRef.current.getBoundingClientRect();

        // Position is distance from right/bottom edges
        const newX = startPosX + deltaX;
        const newY = startPosY + deltaY;

        // Clamp to keep button within viewport
        const clampedX = Math.max(8, Math.min(newX, window.innerWidth - rect.width - 8));
        const clampedY = Math.max(8, Math.min(newY, window.innerHeight - rect.height - 8));

        setPosition({ x: clampedX, y: clampedY });
      }
    };

    const handleMouseUp = () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      setIsDragging(false);

      // Small delay to prevent click event if dragged
      if (hasMoved) {
        setTimeout(() => {
          isDraggingRef.current = false;
        }, 100);
      } else {
        isDraggingRef.current = false;
      }
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    // Prevent opening if we just finished dragging
    if (isDraggingRef.current) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    setIsOpen(true);
  };

  return (
    <>
      {!isOpen ? (
        <Button
          ref={buttonRef}
          variant="floating"
          size="icon"
          leadingIcon="auto_awesome"
          floatingPosition={position}
          dragging={isDragging}
          onMouseDown={handleMouseDown}
          onClick={handleClick}
          aria-label="Open workspace chat"
        />
      ) : null}
      <Modal
        isOpen={isOpen}
        onClose={handleClose}
        fallbackFocus={() => buttonRef.current}
        title="Workspace chat"
        footer={
          messages.length ? (
            <Button variant="ghost" leadingIcon="delete" onClick={handleClear}>
              Clear messages
            </Button>
          ) : undefined
        }
      >
        <Stack>
          <ChatMessages>
            {!messages.length ? <SupportingText>Ask about your pipeline or add an opportunity.</SupportingText> : null}
            {messages.map((message, index) => (
              <ChatMessage
                key={index}
                direction={message.role === "user" ? "sent" : "received"}
                time={message.timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              >
                {formatMarkdown(message.text)}
              </ChatMessage>
            ))}
            {isLoading ? (
              <ChatMessage direction="received">
                <Spinner />
              </ChatMessage>
            ) : null}
            <div ref={messagesEndRef} />
          </ChatMessages>
          <FieldAction
            field={
              <Textarea
                compact
                value={inputValue}
                onChange={(event) => setInputValue(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Type a message"
                aria-label="Message"
                rows={1}
                disabled={isLoading}
              />
            }
            action={
              <Button
                size="icon"
                leadingIcon="send"
                onClick={() => void handleSendMessage()}
                disabled={!inputValue.trim() || isLoading}
                aria-label="Send message"
              />
            }
          />
        </Stack>
      </Modal>
    </>
  );
}
