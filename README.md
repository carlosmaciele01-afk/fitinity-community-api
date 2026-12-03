# Fitinity Community — API REST

API de back-end para a comunidade fitness Fitinity Community, desenvolvida com Node.js, Express e PostgreSQL. O front-end não faz parte desta entrega; a demonstração pode ser feita pelo Postman ou Insomnia.

## 1. Requisitos

- Node.js 18 ou superior
- PostgreSQL
- VS Code
- Postman ou Insomnia

## 2. Preparar o banco de dados

1. Abra o pgAdmin 4 e conecte ao servidor PostgreSQL.
2. Clique com o botão direito em **Databases** e escolha **Create > Database**.
3. Crie o banco com o nome `fitinity_community`.
4. Clique com o botão direito no banco `fitinity_community` e abra **Query Tool**.
5. Abra o arquivo `database/schema.sql` no VS Code, copie todo o conteúdo, cole no Query Tool e clique em **Execute** (ícone de raio).

O script cria as tabelas `users`, `posts`, `likes` e `comments`, com chaves estrangeiras e restrições necessárias.

## 3. Configurar o projeto no VS Code (Windows)

Abra o terminal do VS Code na pasta do projeto e execute:

```powershell
npm.cmd install
```

Crie o arquivo `.env` copiando o `.env.example`. No Windows, você pode executar:

```powershell
Copy-Item .env.example .env
```

Abra o `.env` e substitua `SUA_SENHA_AQUI` pela senha definida na instalação do PostgreSQL. Também troque `JWT_SECRET` por uma chave longa e aleatória. Não compartilhe nem envie o `.env` ao GitHub.

Exemplo de conexão:

```text
DATABASE_URL=postgresql://postgres:SUA_SENHA_AQUI@localhost:5432/fitinity_community
```

Se a senha tiver caracteres especiais (como `@`, `#`, `/` ou `:`), eles devem ser codificados para URL na string de conexão.

## 4. Iniciar a API

No terminal do VS Code:

```powershell
npm.cmd run dev
```

A API ficará disponível em `http://localhost:3000`.

Para verificar se o servidor está funcionando, abra no navegador:

`http://localhost:3000/api/health`

A resposta esperada é semelhante a:

```json
{
  "success": true,
  "message": "Fitinity Community API funcionando."
}
```

## 5. Endpoints

Todas as rotas, exceto cadastro, login e health, exigem o cabeçalho:
### Saúde da API

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/health` | Verificar se a API está funcionando |

`Authorization: Bearer SEU_TOKEN`

### Autenticação

| Método | Rota | Corpo JSON | Descrição |
|---|---|---|---|
| POST | `/api/auth/register` | `{"name":"Ana","email":"ana@email.com","password":"senha123"}` | Cadastrar usuário |
| POST | `/api/auth/login` | `{"email":"ana@email.com","password":"senha123"}` | Login e token JWT |

A senha deve ter pelo menos 8 caracteres e é armazenada como hash bcrypt.

### Perfil

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/users/me` | Consultar perfil autenticado |
| PATCH | `/api/users/me` | Atualizar nome e/ou e-mail |
| POST | `/api/users/me/avatar` | Enviar foto de perfil |
| DELETE | `/api/users/me/avatar` | Excluir foto de perfil |

Para upload, use `multipart/form-data` com o campo `image`. Formatos aceitos: JPG, PNG, WEBP e GIF. Limite padrão: 5 MB.

### Publicações e interações

| Método | Rota | Corpo | Descrição |
|---|---|---|---|
| POST | `/api/posts` | `{"content":"Meu treino de hoje!"}` | Criar publicação |
| GET | `/api/posts` | — | Listar publicações |
| GET | `/api/posts/:id` | — | Consultar publicação |
| PATCH | `/api/posts/:id` | `{"content":"Texto atualizado"}` | Editar publicação própria |
| DELETE | `/api/posts/:id` | — | Excluir publicação própria |
| POST | `/api/posts/:id/likes` | — | Curtir publicação |
| DELETE | `/api/posts/:id/likes` | — | Remover curtida |
| POST | `/api/posts/:id/comments` | `{"content":"Muito bom!"}` | Criar comentário |
| GET | `/api/posts/:id/comments` | — | Listar comentários |
| PATCH | `/api/posts/:id/comments/:commentId` | `{"content":"Comentário editado"}` | Editar comentário próprio |
| DELETE | `/api/posts/:id/comments/:commentId` | — | Excluir comentário próprio |

Para adicionar imagem à publicação, envie `multipart/form-data` com `content` e, opcionalmente, o arquivo no campo `image`. A listagem aceita `limit` e `offset`, por exemplo `/api/posts?limit=10&offset=0`.

## 6. Testes básicos no Postman

1. `GET http://localhost:3000/api/health` — verificar o servidor.
2. `POST http://localhost:3000/api/auth/register` — cadastrar um usuário com nome, e-mail e senha.
3. Repetir o cadastro com o mesmo e-mail — deve retornar HTTP 409.
4. `POST http://localhost:3000/api/auth/login` — entrar com as credenciais e copiar `data.token`.
5. Nas rotas privadas, configurar Authorization > Bearer Token e colar o token.
6. `GET http://localhost:3000/api/users/me` — consultar o perfil.
7. `POST http://localhost:3000/api/posts` — criar uma publicação.
8. `GET http://localhost:3000/api/posts` — listar publicações.
9. Curtir e comentar usando as rotas da tabela acima.
10. Criar um segundo usuário e tentar editar ou excluir a publicação do primeiro — a API deve bloquear a ação com HTTP 403.

Para demonstrar upload, use `multipart/form-data` com uma imagem JPG ou PNG válida. Depois teste um formato não permitido ou um arquivo acima de 5 MB.

### Status HTTP esperados

| Situação | Status |
|---|---|
| Cadastro realizado | 201 |
| E-mail duplicado | 409 |
| Login realizado | 200 |
| Senha incorreta | 401 |
| Rota privada sem token | 401 |
| Token inválido | 401 |
| Publicação criada | 201 |
| Operação sem permissão | 403 |
| Upload com formato inválido | 400 |
| Upload acima de 5 MB | 400 |

## 7. Estrutura do projeto

```text
fitinity-community-api/
├── database/
│   └── schema.sql
├── src/
│   ├── config/
│   ├── controllers/
│   ├── middlewares/
│   ├── routes/
│   ├── utils/
│   ├── app.js
│   └── server.js
├── uploads/
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

## 8. Segurança

- Senhas protegidas com bcrypt.
- Rotas privadas protegidas por JWT.
- Verificação de propriedade para editar e excluir publicações e comentários.
- Consultas parametrizadas ao PostgreSQL.
- Upload com validação de tipo MIME, extensão e tamanho.
- Variáveis de ambiente para credenciais e segredo JWT.
- `.env` e `node_modules` excluídos do Git pelo `.gitignore`.

Antes da entrega, execute a API e faça os testes básicos descritos neste documento. A demonstração deve refletir o que realmente foi executado no seu computador.
