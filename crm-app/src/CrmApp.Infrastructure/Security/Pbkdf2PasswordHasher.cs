using System.Security.Cryptography;
using CrmApp.Application.Abstractions.Services;

namespace CrmApp.Infrastructure.Security;

/// <summary>
/// Hash de senha PBKDF2-HMAC-SHA256 com salt aleatório, no formato "PBKDF2$iterações$salt$hash" (Base64).
/// A senha em texto nunca é gravada; o login recalcula o hash e compara em tempo constante.
/// </summary>
internal sealed class Pbkdf2PasswordHasher : IPasswordHasher
{
    private const int Iterations = 600_000; // recomendação OWASP para PBKDF2-SHA256
    private const int SaltSize = 16;
    private const int HashSize = 32;

    public string Hash(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(SaltSize);
        var hash = Rfc2898DeriveBytes.Pbkdf2(password, salt, Iterations, HashAlgorithmName.SHA256, HashSize);
        return $"PBKDF2${Iterations}${Convert.ToBase64String(salt)}${Convert.ToBase64String(hash)}";
    }

    public bool Verify(string password, string passwordHash)
    {
        var parts = passwordHash.Split('$');
        if (parts is not ["PBKDF2", var iterationsText, var saltText, var hashText] ||
            !int.TryParse(iterationsText, out var iterations) || iterations <= 0)
            return false;

        try
        {
            var expected = Convert.FromBase64String(hashText);
            var actual = Rfc2898DeriveBytes.Pbkdf2(password, Convert.FromBase64String(saltText), iterations,
                HashAlgorithmName.SHA256, expected.Length);
            return CryptographicOperations.FixedTimeEquals(actual, expected);
        }
        catch (FormatException)
        {
            return false;
        }
    }
}
