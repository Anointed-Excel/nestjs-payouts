# NESTJS IN PLAIN ENGLISH
### For Friday 18 December. Read this once, then build.

---

## THE ONE THING TO UNDERSTAND FIRST

NestJS is Express underneath. Literally. `@nestjs/platform-express` is the default,
so every request still goes through the same Express server you already know.

Nest does not replace Express. It tells you where to put your code.

What you do by hand in Express, Nest does with decorators and a container:

- You wire routes by hand. Nest reads them off decorators.
- You pass `req.body` around and validate it yourself. Nest validates it at the door.
- You `require` your service at the top of the file. Nest hands it to you.

That is most of it. The runtime is the same. The request lifecycle is the same.
What changes is the filing system.

**This is also your honest answer on Friday**, and it is true:
*"I have built in Express, not Nest. Same runtime, same request lifecycle. Most of
what Nest adds is structure I was imposing by hand anyway, so it is days to be
productive, not weeks."*

---

## THE FIVE PIECES

### 1. The module

A module is a box that says what belongs together.

**Express:** you had folders, and nothing enforced them.
**Nest:** a class with `@Module({})` listing its controllers and providers.

```ts
@Module({
  controllers: [PayoutsController],
  providers: [PayoutsService],
})
export class PayoutsModule {}
```

Every Nest app has a root `AppModule` that imports the others.

---

### 2. The controller

A controller is your route file. Nothing more.

**Express:**
```js
router.post("/payouts", async (req, res) => {
  const result = await payoutsService.create(req.body);
  res.status(201).json(result);
});
```

**Nest:**
```ts
@Controller("payouts")
export class PayoutsController {
  constructor(private readonly payouts: PayoutsService) {}

  @Post()
  create(@Body() dto: CreatePayoutDto) {
    return this.payouts.create(dto);
  }
}
```

Notice three things:
- `@Controller("payouts")` is the route prefix, so you do not repeat it.
- `@Body()` is `req.body`, already validated.
- You `return` the value. No `res.json()`. Nest serialises it and picks the status
  code (201 for POST, 200 for the rest).

Still need the raw response? Inject it with `@Res()`. You rarely should.

---

### 3. The provider, or service

This is where the actual work lives. A plain class with `@Injectable()`.

```ts
@Injectable()
export class PayoutsService {
  async create(dto: CreatePayoutDto) { ... }
}
```

You never call `new PayoutsService()`. You list it in the module's `providers`,
name it in a constructor, and Nest gives you the one shared instance.

**That is dependency injection, and it is the main thing Nest buys you.**
In Express you imported the module directly, so swapping it in a test meant
mocking the import. Here you swap what the container hands over.

---

### 4. The DTO, plus validation

A DTO is a class describing the shape of the request body.

```ts
export class CreatePayoutDto {
  @IsString() @IsNotEmpty()
  merchantId: string;

  @IsInt() @Min(1)
  amountMinor: number;        // always store money in the smallest unit

  @IsString() @Length(3, 3)
  currency: string;
}
```

Turn it on once in `main.ts`:

```ts
app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
```

Now a bad body is rejected with a 400 before your service is ever called.
`whitelist: true` strips any field you did not declare, which matters on a money
endpoint, because it means a caller cannot smuggle in an extra field.

**Express equivalent:** Joi or Zod in a middleware, and you had to remember to
attach it to every route. Here it is global.

---

### 5. The guard

A guard decides whether a request may proceed. It is auth middleware with a name.

```ts
@Injectable()
export class ApiKeyGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest();
    return req.headers["x-api-key"] === process.env.API_KEY;
  }
}
```

Return `false` and Nest sends 403. Apply it with `@UseGuards(ApiKeyGuard)` on a
controller or a single route.

**Express equivalent:** `app.use(requireAuth)` or passing `requireAuth` into
each route. Same job, declared instead of wired.

---

## THE REQUEST LIFECYCLE, IN ORDER

Know this. It is a likely question, and it is the thing that proves you understand
the framework rather than just its syntax.

```
request
  -> middleware        (same as Express middleware)
  -> guard             (may I proceed? auth lives here)
  -> interceptor       (before)   logging, timing, wrapping the response
  -> pipe              (validation and transformation of the inputs)
  -> CONTROLLER -> SERVICE
  -> interceptor       (after)
  -> exception filter  (only if something threw)
response
```

The two that catch people out:
- **Guards run before pipes.** Authorisation is decided before the body is validated.
- **Exception filters are the only thing that sees a thrown error.** Throw
  `new ConflictException("...")` from deep in a service and it becomes a clean 409.
  You do not catch and re-shape errors in the controller.

---

## THE SMALL THINGS THAT WILL TRIP YOU

- **`reflect-metadata` must be imported once**, at the very top of `main.ts`.
  Decorators do not work without it. This is the single most common first error.
- **`tsconfig.json` needs** `"experimentalDecorators": true` and
  `"emitDecoratorMetadata": true`. Without the second one, injection by type fails
  with a confusing message about an undefined dependency.
- **A provider must be listed in its module.** If you forget, the error is
  "Nest can't resolve dependencies of X". It almost always means that.
- **Constructor order does not matter.** Nest resolves by type, not position.

---

## WHAT TO SAY ON FRIDAY

If NestJS comes up directly, do not hedge and do not oversell:

> "I have shipped in Express, not Nest. I spent this week building a service in it
> so I am not speaking from the docs. Same runtime, same lifecycle. Guards, pipes
> and providers are the structure I was already imposing by hand."

Then show them the thing you built. That sentence is worth very little on its own
and a great deal with a running service behind it.
