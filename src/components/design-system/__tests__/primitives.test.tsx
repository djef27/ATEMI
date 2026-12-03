import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { Button, Price, QuantityStepper, Rating, TextField } from '../primitives';

describe('design system primitives', () => {
  it('prevents quantity changes outside the available range', () => {
    const onChange = jest.fn();
    render(<QuantityStepper value={1} min={1} max={2} onChange={onChange} />);

    expect(screen.getByRole('button', { name: 'Diminuer la quantité' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Augmenter la quantité' }));
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it('disables increasing when the maximum quantity is reached', () => {
    const onChange = jest.fn();
    render(<QuantityStepper value={2} min={1} max={2} onChange={onChange} />);

    expect(screen.getByRole('button', { name: 'Augmenter la quantité' })).toBeDisabled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('does not present a comparison price unless it is greater than the current price', () => {
    const { rerender } = render(<Price amount={1000} compareAt={900} />);
    expect(screen.queryByText(/900/)).not.toBeInTheDocument();

    rerender(<Price amount={1000} compareAt={1200} />);
    expect(screen.getByText(/1\s?200/)).toBeInTheDocument();
  });

  it('keeps disabled actions unavailable', () => {
    render(<Button disabled>Continuer</Button>);
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeDisabled();
  });

  it('associates field errors with their input', () => {
    render(<TextField id="email" label="Adresse e-mail" error="Adresse invalide." />);
    expect(screen.getByLabelText('Adresse e-mail')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Adresse e-mail')).toHaveAccessibleDescription('Adresse invalide.');
  });

  it('does not render a rating for invalid numeric data', () => {
    const { rerender } = render(<Rating value={Number.NaN} count={4} />);
    expect(screen.queryByLabelText(/sur 5/)).not.toBeInTheDocument();

    rerender(<Rating value={4.5} count={1.5} />);
    expect(screen.queryByLabelText(/sur 5/)).not.toBeInTheDocument();
  });
});
