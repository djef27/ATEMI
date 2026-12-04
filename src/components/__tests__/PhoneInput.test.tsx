import { act, fireEvent, render, screen } from '@testing-library/react';
import PhoneInput, { AFRICAN_COUNTRIES } from '@/components/PhoneInput';

describe('PhoneInput', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('moves the cursor to the end of the formatted value on focus', () => {
    jest.useFakeTimers();
    render(<PhoneInput value="12345678" onChange={jest.fn()} />);

    const input = screen.getByRole('textbox') as HTMLInputElement;
    const setSelectionRange = jest.spyOn(input, 'setSelectionRange');

    fireEvent.focus(input);
    act(() => {
      jest.runOnlyPendingTimers();
    });

    expect(setSelectionRange).toHaveBeenCalledWith(11, 11);
  });

  it('parses a pasted international number and updates its country prefix', () => {
    const onChange = jest.fn();
    const onCountryChange = jest.fn();
    render(
      <PhoneInput
        id="phone"
        label="Téléphone"
        value=""
        country="TG"
        countries={AFRICAN_COUNTRIES}
        onChange={onChange}
        onCountryChange={onCountryChange}
      />
    );

    fireEvent.change(screen.getByLabelText('Téléphone'), {
      target: { value: '+229 01 02 03 04' },
    });

    expect(onCountryChange).toHaveBeenCalledWith(AFRICAN_COUNTRIES[0]);
    expect(onChange).toHaveBeenCalledWith('01020304', AFRICAN_COUNTRIES[0]);
  });

  it('associates the phone helper text with the input', () => {
    render(
      <PhoneInput
        id="phone"
        label="Téléphone"
        value=""
        helperText="Saisissez le numéro local."
        onChange={jest.fn()}
      />
    );

    expect(screen.getByLabelText('Téléphone').getAttribute('aria-describedby')).toBe('phone-hint');
    expect(screen.getByText('Saisissez le numéro local.').getAttribute('id')).toBe('phone-hint');
  });
});
