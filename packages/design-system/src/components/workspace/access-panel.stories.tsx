import type { Meta, StoryObj } from "@storybook/react";

import { Button } from "../button";

import { AccessPanel, WorkspaceBrand } from "./workspace-shell";

const meta: Meta<typeof AccessPanel> = {
  title: "UI/AccessPanel",
  component: AccessPanel,
  parameters: { layout: "fullscreen" },
  args: {
    brand: <WorkspaceBrand name="Interview Tracker" />,
  },
};

export default meta;
type Story = StoryObj<typeof AccessPanel>;

export const Default: Story = {
  args: {
    title: "Sign in to Interview Tracker",
    description: "Use your authorized Google account to continue.",
    children: (
      <Button variant="primary" layout="full" leadingIcon="login">
        Continue with Google
      </Button>
    ),
  },
};

export const WarningWithActions: Story = {
  args: {
    tone: "warning",
    icon: "schedule",
    title: "Your session expired",
    description: "Sign in again to pick up where you left off.",
    children: (
      <>
        <Button variant="primary" layout="full" leadingIcon="login">
          Sign in again
        </Button>
        <Button variant="secondary" layout="full" leadingIcon="logout">
          Use a different account
        </Button>
      </>
    ),
  },
};

export const ErrorWithDetails: Story = {
  args: {
    tone: "error",
    icon: "error",
    title: "We couldn't connect to your workspace",
    description: "You're signed in, but we couldn't reach your data. Try again, or sign out and back in.",
    details: {
      content:
        "Error code: invalid_request\nMissing_Refresh_Token_or_Unknown_or_invalid_refresh_token_for_audience_https://api.interviews-tracker.example.com/v1/with/a/very/long/unbroken/path/segment/that/should/wrap/anywhere?client_id=abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    },
    children: (
      <>
        <Button variant="primary" layout="full" leadingIcon="refresh">
          Try again
        </Button>
        <Button variant="secondary" layout="full" leadingIcon="logout">
          Sign out
        </Button>
      </>
    ),
  },
};
