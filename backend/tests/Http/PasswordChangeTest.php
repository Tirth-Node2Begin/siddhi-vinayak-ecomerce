<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Auth\Passwords;
use App\Http\Context;
use App\Http\Response;

/** POST /crm/auth/password/change (backend.md §5.4). */
final class PasswordChangeTest extends ApiTestCase
{
    private const OLD = 'synthetic old password';
    private const NEW = 'synthetic new password';

    public function testAVoluntaryChangeEndsOnlyTheOtherLogins(): void
    {
        $staff = $this->account();
        $updatedAt = $this->db->value('SELECT updatedAt FROM staff WHERE id = ?', [$staff['id']]);
        $other = ['sv_staff' => $this->app->staffSessions()->start($staff['id'], new Context('req_test', $this->ip))];
        $answer = $this->change($staff, self::OLD, self::NEW);
        self::assertSame(200, $answer->status, $answer->body);
        self::assertSame($answer->body, $this->send('GET /crm/auth/me', cookies: $staff['cookies'])->body);
        self::assertSame('UNAUTHENTICATED', self::code($this->send('GET /crm/auth/me', cookies: $other)));
        self::assertTrue(Passwords::verify(self::NEW, $this->db->value('SELECT passwordHash FROM staff WHERE id = ?', [$staff['id']])));
        self::assertSame($updatedAt, $this->db->value('SELECT updatedAt FROM staff WHERE id = ?', [$staff['id']]));
        self::assertSame(
            [['action' => 'staff.password_changed', 'staffId' => $staff['id'], 'before' => null, 'after' => null]],
            $this->db->all('SELECT action, staffId, `before`, `after` FROM audit_logs WHERE entityId = ?', [$staff['id']]),
        );
    }

    public function testAForcedChangeOpensTheRest(): void
    {
        $staff = $this->account(['mustChangePassword' => true]);
        self::assertSame('PASSWORD_CHANGE_REQUIRED', self::code($this->send('GET /crm/staff', cookies: $staff['cookies'])));
        $answer = $this->change($staff, self::OLD, self::NEW);
        self::assertFalse(json_decode($answer->body, true)['mustChangePassword']);
        self::assertSame(200, $this->send('GET /crm/staff', cookies: $staff['cookies'])->status);
    }

    public function testRefusedPasswords(): void
    {
        $staff = $this->account();
        $short = 'Use at least 8 characters.';
        $long = 'Use a shorter password: at most 72 letters and digits. Hindi letters and emoji count as 3 or 4.';
        foreach ([
            'wrong' => ['not this one', self::NEW, ['currentPassword' => 'This is not your current password.']],
            'both' => ['not this one', '1234567', ['currentPassword' => 'This is not your current password.', 'newPassword' => $short]],
            'the same' => [self::OLD, self::OLD, ['newPassword' => 'Choose a password that is different from the current one.']],
            'common' => [self::OLD, 'QWErty123', ['newPassword' => 'This password is too common. Choose another one.']],
            '7 letters in 21 bytes' => [self::OLD, str_repeat('अ', 7), ['newPassword' => $short]],
            '73 bytes' => [self::OLD, str_repeat('x', 73), ['newPassword' => $long]],
            '25 letters in 75 bytes' => [self::OLD, str_repeat('अ', 25), ['newPassword' => $long]],
            'null byte' => [self::OLD, "synthetic\0password", ['newPassword' => 'Remove the hidden characters.']],
        ] as $name => [$current, $new, $fields]) {
            $answer = $this->change($staff, $current, $new);
            self::assertSame([422, $fields], [$answer->status, json_decode($answer->body, true)['error']['fields']], $name);
        }
        self::assertTrue(Passwords::verify(self::OLD, $this->db->value('SELECT passwordHash FROM staff WHERE id = ?', [$staff['id']])));
        self::assertSame(200, $this->change($staff, self::OLD, str_repeat('x', 72))->status);
        // guessing the current password at an open computer stops here
        $this->change($staff, 'guess', self::NEW);
        self::assertSame('RATE_LIMITED', self::code($this->change($staff, 'guess', self::NEW)));
    }

    /** @param array<string, mixed> $staff */
    private function account(array $staff = []): array
    {
        return $this->staff(['staff.manage'], $staff + ['passwordHash' => Passwords::hash(self::OLD)]);
    }

    private function change(array $staff, string $current, string $new): Response
    {
        return $this->send('POST /crm/auth/password/change', cookies: $staff['cookies'], body: ['currentPassword' => $current, 'newPassword' => $new]);
    }
}
