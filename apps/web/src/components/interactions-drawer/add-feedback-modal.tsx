import { useState } from "react";

import {
  Button,
  FormField,
  Inline,
  MaterialIcon,
  Modal,
  PanelActions,
  Select,
  Stack,
  Text,
  Textarea,
} from "@interviews-tracker/design-system";

type AddFeedbackModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (content: string, source?: string) => Promise<void>;
};

export function AddFeedbackModal({ isOpen, onClose, onSubmit }: AddFeedbackModalProps) {
  const [content, setContent] = useState("");
  const [source, setSource] = useState("WhatsApp");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleClose = () => {
    setContent("");
    setSource("WhatsApp");
    onClose();
  };

  const handleSubmit = async () => {
    if (!content.trim()) return;

    setIsSubmitting(true);
    try {
      await onSubmit(content.trim(), source);
      handleClose();
    } catch (error) {
      console.error("Failed to add feedback:", error);
      alert("Failed to add feedback. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Add Feedback" size="md">
      <Stack spacing="comfortable">
        {/* Info */}
        <Text size="detail" tone="muted">
          Paste feedback from WhatsApp, messages, or any text. Our AI will smart-merge it with existing notes.
        </Text>

        {/* Source dropdown */}
        <FormField label="Source">
          <Select value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="WhatsApp">WhatsApp</option>
            <option value="Text Message">Text Message</option>
            <option value="Manual">Manual Note</option>
            <option value="Other">Other</option>
          </Select>
        </FormField>

        {/* Content textarea */}
        <FormField label="Feedback Content">
          <Textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Paste your feedback here..."
            rows={8}
            monospace
          />
        </FormField>

        {/* Actions */}
        <PanelActions>
          <Text as="div" size="detail" tone="muted">
            {content.length} characters
          </Text>
          <Inline alignment="start" spacing="normal">
            <Button type="button" onClick={handleClose} disabled={isSubmitting} variant="secondary">
              Cancel
            </Button>
            <Button
              loading={isSubmitting}
              loadingLabel="Parsing with AI..."
              onClick={handleSubmit}
              disabled={!content.trim() || isSubmitting}
              variant="primary"
            >
              <MaterialIcon name="auto_awesome" size={16} />
              Parse with AI
            </Button>
          </Inline>
        </PanelActions>
      </Stack>
    </Modal>
  );
}
