// Type definitions for @radix-ui/react-progress
declare module '@radix-ui/react-progress' {
  import * as React from 'react';

  interface ProgressProps extends React.HTMLAttributes<HTMLDivElement> {
    value?: number;
    max?: number;
    getValueLabel?(value: number, max: number): string;
    onValueChange?(value: number): void;
  }

  export const Root: React.ForwardRefExoticComponent<
    ProgressProps & React.RefAttributes<HTMLDivElement>
  >;
  
  export const Indicator: React.ForwardRefExoticComponent<
    React.HTMLAttributes<HTMLDivElement> & React.RefAttributes<HTMLDivElement>
  >;

  const Progress: React.ForwardRefExoticComponent<
    ProgressProps & React.RefAttributes<HTMLDivElement>
  > & {
    Root: typeof Root;
    Indicator: typeof Indicator;
  };

  export default Progress;
}

// Type definitions for @/lib/utils
declare module '@/lib/utils' {
  export function cn(...inputs: any[]): string;
}
