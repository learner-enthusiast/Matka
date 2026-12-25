export function bearerToken(header: string | undefined): string | undefined {
  return /^Bearer ([\w.~+/-]{1,8192}=*)$/iu.exec(header ?? "")?.[1];
}
