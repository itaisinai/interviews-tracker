import { useState } from "react";

import type { Meta, StoryObj } from "@storybook/react";

import { SegmentedControl } from "./segmented-control";

const options = [
  { value: "potential", label: "Potential / research" },
  { value: "active", label: "Active" },
  { value: "archived", label: "Archived / rejected" },
];

const meta = {
  title: "Components/SegmentedControl",
  component: SegmentedControl,
  parameters: { layout: "centered" },
  tags: ["autodocs"],
  args: { label: "Pipeline", options, value: [], onChange: () => {} },
} satisfies Meta<typeof SegmentedControl>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoneSelected: Story = {};

export const MultipleSelected: Story = { args: { value: ["potential", "active"] } };

export const Interactive: Story = {
  render: (args) => {
    const [value, setValue] = useState<string[]>([]);
    return <SegmentedControl {...args} value={value} onChange={setValue} />;
  },
};
