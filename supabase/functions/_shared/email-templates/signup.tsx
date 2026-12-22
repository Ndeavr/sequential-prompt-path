/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Text,
} from 'npm:@react-email/components@0.0.22'

interface SignupEmailProps {
  siteName: string
  siteUrl: string
  recipient: string
  confirmationUrl: string
  codeOnly?: boolean
  token?: string
}

export const SignupEmail = ({
  siteName,
  confirmationUrl,
  token,
  codeOnly,
}: SignupEmailProps) => (
  <Html lang="fr" dir="ltr">
    <Head />
    <Preview>{codeOnly ? "Votre code de connexion UNPRO" : "Votre lien UNPRO"}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={logo}>UNPRO</Text>
        {codeOnly ? <>
          <Heading style={h1}>Votre code de connexion</Heading>
          <Text style={text}>Saisissez ce code sur votre ordinateur. Ne le partagez pas.</Text>
          <Text style={code}>{token}</Text>
        </> : <>
          <Heading style={h1}>Confirmez votre courriel</Heading>
          <Text style={text}>Ouvrez ce lien sur votre téléphone pour confirmer votre inscription sur {siteName}. Utilisez seulement le dernier courriel reçu.</Text>
          <Button style={button} href={confirmationUrl}>Confirmer mon courriel</Button>
        </>}
        <Text style={footer}>
          Si vous n'avez pas créé de compte, vous pouvez ignorer ce courriel.
        </Text>
      </Container>
    </Body>
  </Html>
)

export default SignupEmail

const main = { backgroundColor: '#ffffff', fontFamily: "'Manrope', Arial, sans-serif" }
const container = { padding: '28px 32px', maxWidth: '520px', margin: '0 auto' }
const logo = { fontSize: '28px', color: '#145ce6', fontWeight: 'bold' as const, marginBottom: '20px' }
const h1 = { fontSize: '22px', fontWeight: 'bold' as const, color: '#0f172a', margin: '0 0 20px' }
const text = { fontSize: '15px', color: '#6b7280', lineHeight: '1.6', margin: '0 0 20px' }
const button = { backgroundColor: 'hsl(222, 100%, 61%)', color: '#ffffff', fontSize: '15px', fontWeight: '600' as const, borderRadius: '12px', padding: '14px 28px', textDecoration: 'none' }
const footer = { fontSize: '12px', color: '#9ca3af', margin: '30px 0 0' }
const code = { fontSize: '30px', fontWeight: 'bold' as const, letterSpacing: '6px', color: '#0f172a', margin: '8px 0 4px' }
