import { ParamOptionType } from '@dataui/crud-request';

// same as `SwaggerEnumType`, which @nestjs/swagger does not export from its entry point
type SwaggerEnumType =
  | string[]
  | number[]
  | boolean[]
  | Array<string | number | boolean>
  | Record<number, string>;

export interface ParamsOptions {
  [key: string]: ParamOption;
}

export interface ParamOption {
  field?: string;
  type?: ParamOptionType;
  enum?: SwaggerEnumType;
  primary?: boolean;
  disabled?: boolean;
}
