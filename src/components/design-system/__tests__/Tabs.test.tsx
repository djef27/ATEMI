import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { Tabs } from '../Tabs';

describe('Tabs', () => {
  it('moves focus and selection with the arrow keys', () => {
    render(
      <Tabs
        label="Product information"
        items={[
          { id: 'description', label: 'Description', content: 'Description content' },
          { id: 'delivery', label: 'Delivery', content: 'Delivery content' },
        ]}
      />
    );

    const descriptionTab = screen.getByRole('tab', { name: 'Description' });
    const deliveryTab = screen.getByRole('tab', { name: 'Delivery' });

    descriptionTab.focus();
    fireEvent.keyDown(descriptionTab, { key: 'ArrowRight' });

    expect(deliveryTab).toHaveFocus();
    expect(deliveryTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Delivery content');
  });
});
